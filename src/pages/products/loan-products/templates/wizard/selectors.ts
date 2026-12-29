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
import { decimalPattern, holdsExactly } from '../../numberRules'
import {
  firstCycleProblem,
  type CycleState,
} from '../../shared-steps/borrower-cycle/cycleModel'
import {
  allocationProblems,
  type AllocationState,
} from '../../shared-steps/payment-allocation/allocationModel'
import type { FormKey, FormState } from '../config/formState'
import {
  isRecalculationField,
  recalculationChoices,
  recalculationError,
  recalculationFieldShows,
  recalculationOptions,
  type RecalculationError,
} from '../config/interestRecalculation'
import {
  extraVisibleFieldsFor,
  hiddenFieldKeys,
  type TemplateProfile,
} from '../config/profiles'
import {
  isProgressive,
  processingTypeCode,
  strategyChoices,
  usesAdvancedStrategy,
} from '../config/scheduleType'
import { isSemiMonthly, secondRepaymentDayOptions } from '../config/semiMonthly'
import {
  CUSTOM_ONLY_FIELDS,
  TEMPLATE_STEPS,
  type StepId,
  type TemplateField,
  type TemplateStep,
} from '../config/steps'
import type { WizardState, WizardTemplate } from './wizardReducer'

/**
 * What the wizard shows, derived from its state: which fields are visible,
 * which have errors, and which steps still block Create. Pure functions, so
 * each rule is tested without rendering.
 */

/** Everything a step can be checked against. */
export interface WizardValues {
  profile: TemplateProfile
  form: FormState
  allocations: AllocationState
  /** The loan cycle step's rows. */
  cycles: CycleState
  /** The Charges and Accounting steps' values. */
  shared: PostLoanProductsRequest
}

const SEMI_MONTHLY_DAYS: readonly FormKey[] = [
  'firstRepaymentDayOfMonth',
  'secondRepaymentDayOfMonth',
]

/** Shown only while down payment is on, as in Classic's Settings step. */
const DOWN_PAYMENT_DEPENDENTS: readonly FormKey[] = [
  'disbursedAmountPercentageForDownPayment',
  'enableAutoRepaymentForDownPayment',
]

/** Interest calculation period id of "Same as repayment period". */
const SAME_AS_REPAYMENT_PERIOD = 1
/** Interest calculation period id of "Daily". */
const DAILY_INTEREST_PERIOD = 0
/** Days in year id of "Actual". */
const ACTUAL_DAYS_IN_YEAR = 1

/**
 * Whether a field's own condition lets it show, as the Angular wizard's
 * `visibleFields` and `isProfileOrStrategyDeterminedField` decide.
 */
const conditionHolds = (key: FormKey, form: FormState) => {
  if (isRecalculationField(key)) return recalculationFieldShows(key, form)
  if (DOWN_PAYMENT_DEPENDENTS.includes(key)) return !!form.enableDownPayment
  if (SEMI_MONTHLY_DAYS.includes(key)) {
    return isSemiMonthly(form.repaymentFrequencyType)
  }
  switch (key) {
    // Classic shows the tranche settings only for a multi-disburse product
    case 'maxTrancheCount':
    case 'outstandingLoanBalance':
    case 'disallowExpectedDisbursements':
      return !!form.multiDisburseLoan
    // Fineract takes it only for tranches on a Progressive schedule
    case 'allowFullTermForTranche':
      return !!form.multiDisburseLoan && isProgressive(form.loanScheduleType)
    // Fineract takes the guarantee amounts only while funds are held
    case 'mandatoryGuarantee':
    case 'minimumGuaranteeFromOwnFunds':
    case 'minimumGuaranteeFromGuarantor':
      return !!form.holdGuaranteeFunds
    // Fineract takes the flag only for "Same as repayment period"
    case 'allowPartialPeriodInterestCalculation':
      return (
        Number(form.interestCalculationPeriodType) === SAME_AS_REPAYMENT_PERIOD
      )
    // Without the advanced strategy the processing type is no choice
    case 'loanScheduleProcessingType':
      return usesAdvancedStrategy(form)
    // Fineract takes it only with the advanced strategy and actual days
    case 'daysInYearCustomStrategy':
      return (
        usesAdvancedStrategy(form) &&
        Number(form.daysInYearType) === ACTUAL_DAYS_IN_YEAR
      )
    default:
      return true
  }
}

/**
 * The step's fields a template shows, decided as the Angular wizard's
 * `visibleFields` decides: not a hidden default and not a Custom/Advanced
 * field, unless the template lists it among its extra visible fields; then
 * only while the values it depends on allow it.
 */
export const visibleFields = (
  step: TemplateStep,
  form: FormState,
  profile: TemplateProfile
) => {
  const hidden = hiddenFieldKeys(profile)
  const extra = extraVisibleFieldsFor(profile)
  return step.fields.filter(
    ({ key }) =>
      (extra.includes(key) ||
        !(hidden.has(key) || CUSTOM_ONLY_FIELDS.has(key))) &&
      conditionHolds(key, form)
  )
}

/**
 * The steps the wizard shows, as Angular's `computeVisibleSteps` decides:
 * Payment Allocation only with the advanced payment allocation strategy, and
 * the loan cycle step only while the terms vary by loan cycle, which just JLG
 * lets the user turn on.
 */
export const visibleSteps = (steps: readonly TemplateStep[], form: FormState) =>
  steps.filter(step => {
    switch (step.kind) {
      case 'paymentAllocation':
        return usesAdvancedStrategy(form)
      case 'borrowerCycle':
        return !!form.useBorrowerCycle
      default:
        return true
    }
  })

/** Shown but not editable: semi-monthly always repays every 1. */
export const isLocked = (field: TemplateField, form: FormState) =>
  field.key === 'repaymentEvery' && isSemiMonthly(form.repaymentFrequencyType)

export type FieldError =
  | 'required'
  | 'min'
  | 'max'
  | 'decimals'
  | 'precision'
  | 'maxLength'
  | 'repayments'
  | 'guaranteeSum'
  | 'tranchesWithEqualAmortization'
  | 'tranchesPeriod'
  | RecalculationError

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

/** The decimal places of a guarantee percentage (DECIMAL(19, 5) columns). */
const GUARANTEE_DECIMALS = 5

/**
 * A guarantee amount in whole units of the last decimal place, worked out from
 * its digits: a scaled number past 2^53 would lose the smallest unit. Only for
 * a blank or a value that passed its own checks (digits with up to 5 decimals).
 */
const guaranteeUnits = (value: FormState[FormKey]) => {
  if (value === null || value === '') return 0n
  const [whole, fraction = ''] = String(value).replace(',', '.').split('.')
  return BigInt(whole + fraction.padEnd(GUARANTEE_DECIMALS, '0'))
}

/** The minimums the mandatory guarantee has to cover together. */
const GUARANTEE_MINIMUMS = [
  'minimumGuaranteeFromOwnFunds',
  'minimumGuaranteeFromGuarantor',
] as const satisfies readonly FormKey[]

/**
 * Whether the mandatory guarantee is less than the two minimums together,
 * which Fineract refuses (LoanProductDataValidator.validateGuaranteeParams).
 * A blank minimum counts as 0. Angular leaves the check to Fineract. The
 * minimums are compared only once each passes its own checks, so a value past
 * what a number holds never reaches the arithmetic.
 */
const belowGuaranteeMinimums = (form: FormState) =>
  GUARANTEE_MINIMUMS.every(
    key =>
      fieldError(
        TEMPLATE_STEPS.flatMap(step => step.fields).find(
          field => field.key === key
        )!,
        form
      ) === null
  ) &&
  guaranteeUnits(form.mandatoryGuarantee) <
    guaranteeUnits(form.minimumGuaranteeFromOwnFunds) +
      guaranteeUnits(form.minimumGuaranteeFromGuarantor)

/**
 * What Fineract refuses about multi-disburse that the Angular wizard lets
 * through (LoanProductDataValidator): tranches with equal amortization; and
 * on a Cumulative schedule, tranches unless interest is daily or calculated
 * for the exact days of a partial period.
 */
const multiDisburseError = (form: FormState): FieldError | null => {
  if (!form.multiDisburseLoan) return null
  if (form.isEqualAmortization) return 'tranchesWithEqualAmortization'
  return !isProgressive(form.loanScheduleType) &&
    Number(form.interestCalculationPeriodType) !== DAILY_INTEREST_PERIOD &&
    !form.allowPartialPeriodInterestCalculation
    ? 'tranchesPeriod'
    : null
}

/**
 * The first rule a value breaks, in Angular's order (required, min, max,
 * pattern, maxlength), with digits a number would lose after the pattern, then
 * the repayments limit, or `null`. Visibility is the caller's: a hidden field
 * is never checked.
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
  if (field.max !== undefined && Number(value) > field.max) return 'max'
  if (
    field.decimals !== undefined &&
    !decimalPattern(field.decimals).test(String(value))
  ) {
    return 'decimals'
  }
  if (field.type === 'number' && !holdsExactly(String(value))) {
    return 'precision'
  }
  if (field.maxLength !== undefined && String(value).length > field.maxLength) {
    return 'maxLength'
  }
  if (exceedsRepayments(field, Number(value), form)) return 'repayments'
  if (field.key === 'mandatoryGuarantee' && belowGuaranteeMinimums(form)) {
    return 'guaranteeSum'
  }
  if (field.key === 'multiDisburseLoan') return multiDisburseError(form)
  return recalculationError(field.key, form)
}

/** Whether nothing on the step would stop Create. */
export const stepIsValid = (
  step: TemplateStep,
  { profile, form, allocations, cycles, shared }: WizardValues
): boolean => {
  switch (step.kind) {
    case 'fields':
      return visibleFields(step, form, profile).every(
        field => fieldError(field, form) === null
      )
    case 'paymentAllocation':
      return (
        allocationProblems(allocations, processingTypeCode(form)).length === 0
      )
    case 'borrowerCycle':
      return firstCycleProblem(cycles) === null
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

/**
 * The step to open for a step id: the id's own step while it shows, or else
 * the nearest shown step before it, as Angular's `nearestEarlierStepIndex`
 * falls back (moving on would skip what the user has not seen). An id no step
 * has opens the first step.
 */
export const shownStep = (
  id: string | null,
  steps: readonly TemplateStep[],
  shown: readonly TemplateStep[]
): StepId => {
  const position = steps.findIndex(step => step.id === id)
  const earlier = steps
    .slice(0, position + 1)
    .reverse()
    .find(step => shown.includes(step))
  return (position < 0 ? undefined : earlier)?.id ?? shown[0].id
}

/**
 * A select's option values. Template lists give codes: the currencies, the
 * custom days in year strategies, and the strategies the schedule type allows.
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
    case 'delinquencyBucketOptions':
      // "None" first, as in Classic
      return [
        '',
        ...Array.from(
          (template as WizardTemplate).delinquencyBucketOptions ?? []
        ).flatMap(option => (option.id === undefined ? [] : [option.id])),
      ]
    case 'transactionProcessingStrategyOptions':
      return strategyChoices(
        form.loanScheduleType,
        Array.from(template.transactionProcessingStrategyOptions ?? []).flatMap(
          option => (option.code ? [option.code] : [])
        )
      )
    case 'daysInYearCustomStrategyOptions':
      return Array.from(
        (template as WizardTemplate).daysInYearCustomStrategyOptions ?? []
      ).flatMap(option => (option.id ? [option.id] : []))
    case 'preClosureInterestCalculationStrategyOptions':
    case 'rescheduleStrategyTypeOptions':
    case 'interestRecalculationCompoundingTypeOptions':
    case 'interestRecalculationFrequencyTypeOptions':
    case 'interestRecalculationNthDayTypeOptions':
    case 'interestRecalculationDayOfWeekTypeOptions':
      return recalculationChoices(field, form, recalculationOptions(template))
    default:
      return field.options ?? []
  }
}
