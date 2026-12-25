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
  recalculationOptions,
  withAllowedRescheduleStrategy,
  withRecalculationDefaults,
  type RecalculationOptions,
} from '../config/interestRecalculation'
import {
  forcesProgressiveStack,
  hiddenDefaultsFor,
  initialOverridesFor,
  initialStateFor,
  type TemplateProfile,
} from '../config/profiles'
import { isProgressive, strategyChoices } from '../config/scheduleType'
import { isSemiMonthly } from '../config/semiMonthly'
import type { StepId } from '../config/steps'

/** Interest calculation period id of "Same as repayment period". */
const SAME_AS_REPAYMENT_PERIOD = 1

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
  /** The Fineract template's repayment strategy codes. */
  strategies: readonly string[]
  /** The Fineract template's interest recalculation options. */
  recalculationOptions: RecalculationOptions
}

/**
 * The template fields the wizard starts from. Fineract sends the term and
 * schedule defaults too, but the generated client leaves them out of the
 * type, and names the custom strategy options differently.
 */
export type WizardTemplate = GetLoanProductsTemplateResponse & {
  allowPartialPeriodInterestCalculation?: boolean | null
  isEqualAmortization?: boolean | null
  loanScheduleType?: { value?: string } | null
  loanScheduleProcessingType?: { value?: string } | null
  transactionProcessingStrategyCode?: string | null
  principalThresholdForLastInstallment?: number | null
  canUseForTopup?: boolean | null
  daysInYearCustomStrategyOptions?: Array<{ id?: string; value?: string }>
  principal?: number | null
  numberOfRepayments?: number | null
  interestRatePerPeriod?: number | null
  repaymentEvery?: number | null
  graceOnPrincipalPayment?: number | null
  graceOnInterestPayment?: number | null
  interestFreePeriod?: number | null
  multiDisburseLoan?: boolean | null
  maxTrancheCount?: number | null
  allowFullTermForTranche?: boolean | null
  overdueDaysForNPA?: number | null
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
  strategies: [],
  recalculationOptions: recalculationOptions({}),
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
 * The schedule type and strategy from the Fineract template, for a template
 * that lets the user choose them; the others stay on Progressive and the
 * advanced strategy, as in Angular.
 */
const seededSchedule = (
  template: WizardTemplate,
  profile: TemplateProfile
): Partial<FormState> =>
  forcesProgressiveStack(profile)
    ? {}
    : {
        loanScheduleType:
          template.loanScheduleType?.value ??
          INITIAL_FORM_STATE.loanScheduleType,
        transactionProcessingStrategyCode:
          template.transactionProcessingStrategyCode ??
          INITIAL_FORM_STATE.transactionProcessingStrategyCode,
      }

/**
 * Multi-disburse as the request sends it. A template that fixes it in its
 * hidden defaults keeps that value in the form, so the tranche count shows
 * whenever the request carries it. Angular takes the Fineract template's
 * value instead, which can hide a tranche count Education still sends.
 */
const seededMultiDisburse = (
  template: WizardTemplate,
  profile: TemplateProfile
): FormValue => {
  const pinned = hiddenDefaultsFor(profile).multiDisburseLoan
  return typeof pinned === 'boolean'
    ? pinned
    : (template.multiDisburseLoan ?? INITIAL_FORM_STATE.multiDisburseLoan)
}

/**
 * The fields a template can show, filled from the Fineract template as the
 * Angular wizard's `syncTemplateDefaults` fills them. Fields a template hides
 * take them too, but the template's hidden defaults replace them in the
 * request anyway.
 */
const seededFields = (
  template: WizardTemplate,
  profile: TemplateProfile
): Partial<FormState> => ({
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
  allowPartialPeriodInterestCalculation:
    template.allowPartialPeriodInterestCalculation ??
    INITIAL_FORM_STATE.allowPartialPeriodInterestCalculation,
  isEqualAmortization:
    template.isEqualAmortization ?? INITIAL_FORM_STATE.isEqualAmortization,
  ...seededSchedule(template, profile),
  loanScheduleProcessingType:
    template.loanScheduleProcessingType?.value ??
    INITIAL_FORM_STATE.loanScheduleProcessingType,
  daysInYearType:
    template.daysInYearType?.id ?? INITIAL_FORM_STATE.daysInYearType,
  daysInYearCustomStrategy:
    template.daysInYearCustomStrategy?.id ??
    INITIAL_FORM_STATE.daysInYearCustomStrategy,
  daysInMonthType:
    template.daysInMonthType?.id ?? INITIAL_FORM_STATE.daysInMonthType,
  principalThresholdForLastInstallment:
    template.principalThresholdForLastInstallment ??
    INITIAL_FORM_STATE.principalThresholdForLastInstallment,
  canUseForTopup: template.canUseForTopup ?? INITIAL_FORM_STATE.canUseForTopup,
  isInterestRecalculationEnabled:
    template.isInterestRecalculationEnabled ??
    INITIAL_FORM_STATE.isInterestRecalculationEnabled,
  delinquencyBucketId: templateBucket(template),
  multiDisburseLoan: seededMultiDisburse(template, profile),
  maxTrancheCount:
    template.maxTrancheCount ?? INITIAL_FORM_STATE.maxTrancheCount,
  allowFullTermForTranche:
    template.allowFullTermForTranche ??
    INITIAL_FORM_STATE.allowFullTermForTranche,
  overdueDaysForNPA:
    template.overdueDaysForNPA ?? INITIAL_FORM_STATE.overdueDaysForNPA,
})

/** The Fineract template's strategy codes. */
const templateStrategies = (template: WizardTemplate) =>
  Array.from(template.transactionProcessingStrategyOptions ?? []).flatMap(
    option => (option.code ? [option.code] : [])
  )

/** What the Fineract template offers the rules below. */
type TemplateChoices = Pick<WizardState, 'strategies' | 'recalculationOptions'>

/**
 * The settings kept consistent as the Angular wizard's `syncDependentResets`
 * keeps them. A schedule type change moves a strategy it no longer offers to
 * the first one it does; only a real change does, so a strategy seeded with
 * the form is left alone. The reschedule strategy is always kept to one the
 * schedule type takes, which Angular checks only on a type change. Leaving
 * "Same as repayment period" turns off the partial period flag, which
 * Fineract takes for no other period type. Turning multi-disburse off turns off
 * the two flags only a loan in tranches has, and leaving Progressive turns off
 * the full term for tranches. Then each interest recalculation
 * select that shows and is empty starts on its first option
 * (`seedInterestRecalculationDefaults`).
 */
const withScheduleRules = (
  previous: FormState,
  next: FormState,
  { strategies, recalculationOptions }: TemplateChoices
): FormState => {
  let form = { ...next }
  if (
    isProgressive(previous.loanScheduleType) !==
    isProgressive(form.loanScheduleType)
  ) {
    const choices = strategyChoices(form.loanScheduleType, strategies)
    if (
      choices.length > 0 &&
      !choices.includes(String(form.transactionProcessingStrategyCode))
    ) {
      form.transactionProcessingStrategyCode = choices[0]
    }
  }
  if (previous.multiDisburseLoan && !form.multiDisburseLoan) {
    form.disallowExpectedDisbursements = false
    form.allowFullTermForTranche = false
  }
  if (
    isProgressive(previous.loanScheduleType) &&
    !isProgressive(form.loanScheduleType)
  ) {
    form.allowFullTermForTranche = false
  }
  if (
    Number(form.interestCalculationPeriodType) !== SAME_AS_REPAYMENT_PERIOD &&
    form.allowPartialPeriodInterestCalculation
  ) {
    form.allowPartialPeriodInterestCalculation = false
  }
  // A reschedule strategy the schedule type doesn't take is moved, also when
  // recalculation comes back on after the type changed while it was off
  form = withAllowedRescheduleStrategy(form, recalculationOptions)
  // Last, so a select the rules above show starts on its first option
  return withRecalculationDefaults(form, recalculationOptions)
}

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
    case 'templateLoaded': {
      const form = withSemiMonthlyRules(state.form, {
        ...state.form,
        ...seededFields(action.template, state.profile),
        // A template's own starting values win, as Angular spreads them last
        ...initialOverridesFor(state.profile),
      })
      const choices: TemplateChoices = {
        strategies: templateStrategies(action.template),
        recalculationOptions: recalculationOptions(action.template),
      }
      return {
        ...state,
        ...choices,
        // Loading is no schedule type change: nothing moves the strategy
        form: withScheduleRules(form, form, choices),
      }
    }
    case 'setField': {
      const next = { ...state.form, [action.key]: action.value }
      return {
        ...state,
        form: withScheduleRules(
          state.form,
          withSemiMonthlyRules(state.form, next),
          state
        ),
      }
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
