/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type {
  GetLoanProductsTemplateResponse,
  PostLoanProductsRequest,
} from '@/fineract-api'
import {
  incompleteMappings,
  missingAccounts,
} from '../../loanProductAccounting'
import {
  HORIZONTAL_PROCESSING,
  PROGRESSIVE_SCHEDULE,
  strategyOptionsFor,
} from '../../loanScheduleRules'
import {
  allocationProblems,
  type AllocationState,
} from '../../shared-steps/payment-allocation/allocationModel'
import type { FormKey, FormState } from '../config/formState'
import { isSemiMonthly, secondRepaymentDayOptions } from '../config/semiMonthly'
import type { StepId, TemplateField, TemplateStep } from '../config/steps'
import type { WizardState } from './wizardReducer'

/**
 * What the wizard shows, derived from its state: which fields are visible,
 * which have errors, and which steps still block Create. Pure functions, so
 * each rule is tested without rendering.
 */

/** Everything a step can be checked against. */
export interface WizardValues {
  form: FormState
  allocations: AllocationState
  /** The Charges and Accounting steps' values. */
  shared: PostLoanProductsRequest
}

const SEMI_MONTHLY_DAYS: readonly FormKey[] = [
  'firstRepaymentDayOfMonth',
  'secondRepaymentDayOfMonth',
]

/** The step's fields to show: the due days only on the semi-monthly frequency. */
export const visibleFields = (step: TemplateStep, form: FormState) =>
  step.fields.filter(
    field =>
      !SEMI_MONTHLY_DAYS.includes(field.key) ||
      isSemiMonthly(form.repaymentFrequencyType)
  )

/** Shown but not editable: semi-monthly always repays every 1. */
export const isLocked = (field: TemplateField, form: FormState) =>
  field.key === 'repaymentEvery' && isSemiMonthly(form.repaymentFrequencyType)

export type FieldError =
  | 'required'
  | 'min'
  | 'decimals'
  | 'maxLength'
  | 'repayments'

/** Classic's decimal pattern: digits, then up to `decimals` places. */
const decimalPattern = (decimals: number) =>
  decimals === 0 ? /^\d+$/ : new RegExp(`^\\d+([.,]\\d{1,${decimals}})?$`)

/** The number of repayments, once it is a number. */
export const repaymentCount = (form: FormState): number | null => {
  const { numberOfRepayments } = form
  if (numberOfRepayments === null || numberOfRepayments === '') return null
  const count = Number(numberOfRepayments)
  return Number.isFinite(count) ? count : null
}

/**
 * Whether a value breaks its limit from the number of repayments. Fineract
 * refuses a grace period as long as the loan and an interest free period
 * longer than it (LoanProductDataValidator
 * .validateRepaymentPeriodWithGraceSettings). Angular sends neither check:
 * it drops such a grace period from the request without a word.
 */
const exceedsRepayments = (
  field: TemplateField,
  value: number,
  form: FormState
) => {
  const count = repaymentCount(form)
  if (count === null || !field.repaymentsLimit) return false
  return field.repaymentsLimit === 'below' ? value >= count : value > count
}

/**
 * The first rule a value breaks, in Angular's order (required, min, pattern,
 * maxlength), then the repayments limit, or `null`. Visibility is the
 * caller's: a hidden field is never checked.
 */
export const fieldError = (
  field: TemplateField,
  form: FormState
): FieldError | null => {
  const value = form[field.key]
  if (value === null || value === '') {
    return field.required ? 'required' : null
  }
  if (field.min !== undefined && Number(value) < field.min) return 'min'
  if (
    field.decimals !== undefined &&
    !decimalPattern(field.decimals).test(String(value))
  ) {
    return 'decimals'
  }
  if (field.maxLength !== undefined && String(value).length > field.maxLength) {
    return 'maxLength'
  }
  if (exceedsRepayments(field, Number(value), form)) return 'repayments'
  return null
}

/** Whether nothing on the step would stop Create. */
export const stepIsValid = (
  step: TemplateStep,
  { form, allocations, shared }: WizardValues
): boolean => {
  switch (step.kind) {
    case 'fields':
      return visibleFields(step, form).every(
        field => fieldError(field, form) === null
      )
    case 'paymentAllocation':
      // Every guided template processes horizontally (a hidden default)
      return allocationProblems(allocations, HORIZONTAL_PROCESSING).length === 0
    case 'accounting': {
      const values = shared as Record<string, unknown>
      return (
        missingAccounts(shared.accountingRule, values).length === 0 &&
        incompleteMappings(values).length === 0
      )
    }
    case 'charges':
    case 'review':
      return true
  }
}

export type StepStatus = 'current' | 'done' | 'attention' | 'todo'

/**
 * How a step's header shows it, as the Angular wizard decides: a step with
 * problems needs attention once the user has left it or tried to create;
 * a step left without problems is done.
 */
export const stepStatus = (
  step: StepId,
  state: WizardState,
  valid: boolean
): StepStatus => {
  const left = state.visited.includes(step)
  if (!valid && (left || state.submitAttempted)) return 'attention'
  if (step === state.currentStep) return 'current'
  return left && valid ? 'done' : 'todo'
}

/** Whether a field step shows its errors before each field is touched. */
export const showsStepErrors = (step: StepId, state: WizardState) =>
  state.submitAttempted || state.visited.includes(step)

/** The steps that stop Create, in order. */
export const submitBlockers = (
  steps: readonly TemplateStep[],
  values: WizardValues
): StepId[] =>
  steps.filter(step => !stepIsValid(step, values)).map(step => step.id)

/** The step `?step=` names, or the first step for anything else. */
export const stepFromUrl = (
  param: string | null,
  steps: readonly TemplateStep[]
): StepId => steps.find(step => step.id === param)?.id ?? steps[0].id

/**
 * A select's option values. Template lists give codes: the currencies, and
 * the strategies a Progressive schedule allows (only the advanced one).
 */
export const fieldOptions = (
  field: TemplateField,
  form: FormState,
  template: GetLoanProductsTemplateResponse
): readonly (string | number)[] => {
  if (field.key === 'secondRepaymentDayOfMonth') {
    return secondRepaymentDayOptions(form.firstRepaymentDayOfMonth)
  }
  switch (field.optionsFrom) {
    case 'currencyOptions':
      return Array.from(template.currencyOptions ?? []).flatMap(option =>
        option.code ? [option.code] : []
      )
    case 'transactionProcessingStrategyOptions':
      return strategyOptionsFor(
        PROGRESSIVE_SCHEDULE,
        template.transactionProcessingStrategyOptions
      ).flatMap(option => (option.code ? [option.code] : []))
    default:
      return field.options ?? []
  }
}
