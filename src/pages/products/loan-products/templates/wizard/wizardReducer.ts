/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { GetLoanProductsTemplateResponse } from '@/fineract-api'
import {
  INITIAL_FORM_STATE,
  type FormKey,
  type FormState,
  type FormValue,
} from '../config/formState'
import {
  initialOverridesFor,
  initialStateFor,
  type TemplateProfile,
} from '../config/profiles'
import { isSemiMonthly } from '../config/semiMonthly'
import type { StepId } from '../config/steps'

/**
 * The wizard's state and every change to it. The rules that tie one field to
 * another run here, so each change leaves a consistent form behind; the
 * selectors then only read it.
 */

export interface WizardState {
  profile: TemplateProfile
  form: FormState
  currentStep: StepId
  /** The steps the user has left, in the order they left them. */
  visited: StepId[]
  /** Set by the first Create, so every step with problems shows them. */
  submitAttempted: boolean
}

/**
 * The template fields the wizard starts from. Fineract sends the term
 * defaults too, but the generated client leaves them out of the type.
 */
export type WizardTemplate = GetLoanProductsTemplateResponse & {
  principal?: number | null
  numberOfRepayments?: number | null
  interestRatePerPeriod?: number | null
  repaymentEvery?: number | null
  graceOnPrincipalPayment?: number | null
  graceOnInterestPayment?: number | null
  interestFreePeriod?: number | null
  /** The bucket the template assigns; an id of 0 or less means none. */
  delinquencyBucket?: { id?: number } | null
  delinquencyBucketId?: number | null
  delinquencyBucketOptions?: Array<{ id?: number; name?: string }>
}

export type WizardAction =
  | { type: 'templateLoaded'; template: WizardTemplate }
  | { type: 'setField'; key: FormKey; value: FormValue }
  | { type: 'openStep'; step: StepId }
  | { type: 'attemptSubmit' }

export const initialWizardState = ({
  profile,
  step,
}: {
  profile: TemplateProfile
  step: StepId
}): WizardState => ({
  profile,
  form: initialStateFor(profile),
  currentStep: step,
  visited: [],
  submitAttempted: false,
})

/**
 * The bucket the Fineract template assigns, as Angular's
 * `getDefaultDelinquencyBucketId` reads it; "None" ('') without one.
 */
const templateBucket = (template: WizardTemplate) => {
  const { delinquencyBucket } = template
  if (delinquencyBucket) {
    return delinquencyBucket.id !== undefined && delinquencyBucket.id > 0
      ? delinquencyBucket.id
      : null
  }
  return template.delinquencyBucketId ?? INITIAL_FORM_STATE.delinquencyBucketId
}

/**
 * The fields a template can show, filled from the Fineract template as the
 * Angular wizard's `syncTemplateDefaults` fills them. Hidden fields are left
 * alone: the template's hidden defaults replace them in the request anyway.
 * The strategy is not seeded either; it stays on the advanced one.
 */
const seededFields = (template: WizardTemplate): Partial<FormState> => ({
  currencyCode:
    Array.from(template.currencyOptions ?? [])[0]?.code ||
    INITIAL_FORM_STATE.currencyCode,
  principal: template.principal ?? '',
  numberOfRepayments:
    template.numberOfRepayments ?? INITIAL_FORM_STATE.numberOfRepayments,
  interestRatePerPeriod: template.interestRatePerPeriod ?? '',
  interestRateFrequencyType: template.interestRateFrequencyType?.id ?? 2,
  repaymentEvery: template.repaymentEvery ?? INITIAL_FORM_STATE.repaymentEvery,
  repaymentFrequencyType: template.repaymentFrequencyType?.id ?? 2,
  amortizationType:
    template.amortizationType?.id ?? INITIAL_FORM_STATE.amortizationType,
  interestType: template.interestType?.id ?? INITIAL_FORM_STATE.interestType,
  interestCalculationPeriodType:
    template.interestCalculationPeriodType?.id ??
    INITIAL_FORM_STATE.interestCalculationPeriodType,
  graceOnPrincipalPayment:
    template.graceOnPrincipalPayment ??
    INITIAL_FORM_STATE.graceOnPrincipalPayment,
  graceOnInterestPayment:
    template.graceOnInterestPayment ??
    INITIAL_FORM_STATE.graceOnInterestPayment,
  interestFreePeriod:
    template.interestFreePeriod ?? INITIAL_FORM_STATE.interestFreePeriod,
  delinquencyBucketId: templateBucket(template),
})

/**
 * The repayment fields kept consistent, as the Angular wizard's
 * `syncSemiMonthlyControls` keeps them: a second day must come after the
 * first, the semi-monthly frequency repays every 1, and leaving it clears
 * both days.
 */
const withSemiMonthlyRules = (
  previous: FormState,
  next: FormState
): FormState => {
  const form = { ...next }
  const first = form.firstRepaymentDayOfMonth
  const second = form.secondRepaymentDayOfMonth
  if (first !== null && second !== null && Number(second) <= Number(first)) {
    form.secondRepaymentDayOfMonth = null
  }
  if (isSemiMonthly(form.repaymentFrequencyType)) {
    form.repaymentEvery = 1
  } else if (isSemiMonthly(previous.repaymentFrequencyType)) {
    form.firstRepaymentDayOfMonth = null
    form.secondRepaymentDayOfMonth = null
  }
  return form
}

export const wizardReducer = (
  state: WizardState,
  action: WizardAction
): WizardState => {
  switch (action.type) {
    case 'templateLoaded':
      return {
        ...state,
        form: withSemiMonthlyRules(state.form, {
          ...state.form,
          ...seededFields(action.template),
          // A template's own starting values win, as Angular spreads them last
          ...initialOverridesFor(state.profile),
        }),
      }
    case 'setField':
      return {
        ...state,
        form: withSemiMonthlyRules(state.form, {
          ...state.form,
          [action.key]: action.value,
        }),
      }
    case 'openStep': {
      if (action.step === state.currentStep) return state
      const left = state.currentStep
      return {
        ...state,
        currentStep: action.step,
        visited: state.visited.includes(left)
          ? state.visited
          : [...state.visited, left],
      }
    }
    case 'attemptSubmit':
      return { ...state, submitAttempted: true }
  }
}
