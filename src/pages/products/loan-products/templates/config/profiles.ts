/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { ADVANCED_PAYMENT_ALLOCATION_STRATEGY } from '../../loanScheduleRules'
import { INITIAL_FORM_STATE, type FormState, type FormValue } from './formState'

/**
 * The guided templates the wizard runs. Each template PR adds its profile here,
 * with its hidden defaults and payload rules.
 */
export type TemplateProfile = 'personal'

/** The wizard's path segment for each template, as on the landing cards. */
const PROFILE_ROUTES: Readonly<Record<string, TemplateProfile>> = {
  'personal-loan': 'personal',
}

/** The template a path segment opens, or `null` for one no wizard has. */
export const profileForRoute = (route: string | undefined) =>
  route !== undefined &&
  Object.prototype.hasOwnProperty.call(PROFILE_ROUTES, route)
    ? PROFILE_ROUTES[route]
    : null

export type HiddenDefaultValue = FormValue | readonly never[]

/**
 * What a template sends without showing it. These values win over the form
 * (`buildPayload` spreads them last), so a template never lists a field it
 * shows here.
 */
export type HiddenDefaults = Readonly<Record<string, HiddenDefaultValue>>

/** Ported from the Angular web app's `HIDDEN_DEFAULTS` (loan-product.config.ts). */
const PERSONAL_HIDDEN_DEFAULTS: HiddenDefaults = {
  description: 'Personal Loan Product',
  includeInBorrowerCycle: true,
  digitsAfterDecimal: 2,
  inMultiplesOf: 1,
  // An installment is a plain split of the financed amount, never rounded up
  installmentAmountInMultiplesOf: 1,
  useBorrowerCycle: false,
  isLinkedToFloatingInterestRates: false,
  allowApprovedDisbursedAmountsOverApplied: false,
  overAppliedCalculationType: null,
  overAppliedNumber: null,
  interestRecognitionOnDisbursementDate: false,
  principalVariationsForBorrowerCycle: [],
  numberOfRepaymentVariationsForBorrowerCycle: [],
  repaymentStartDateType: 1,
  interestRateVariationsForBorrowerCycle: [],
  inArrearsTolerance: 50,
  canDefineInstallmentAmount: true,
  graceOnArrearsAgeing: 5,
  overdueDaysForNPA: 90,
  accountMovesOutOfNPAOnlyOnArrearsCompletion: true,
  allowVariableInstallments: true,
  holdGuaranteeFunds: false,
  multiDisburseLoan: true,
  maxTrancheCount: 4,
  outstandingLoanBalance: 100000,
  disallowExpectedDisbursements: true,
  allowFullTermForTranche: false,
  'allowAttributeOverrides.amortizationType': true,
  'allowAttributeOverrides.interestType': true,
  'allowAttributeOverrides.transactionProcessingStrategyCode': true,
  'allowAttributeOverrides.interestCalculationPeriodType': true,
  'allowAttributeOverrides.inArrearsTolerance': true,
  'allowAttributeOverrides.repaymentEvery': true,
  'allowAttributeOverrides.graceOnPrincipalAndInterestPayment': true,
  'allowAttributeOverrides.graceOnArrearsAgeing': true,
  enableDownPayment: true,
  loanChargeOffBehaviour: 'REGULAR',
  enableInstallmentLevelDelinquency: false,
  useGlobalConfigForRepaymentEvent: true,
  dueDaysForRepaymentEvent: 1,
  overDueDaysForRepaymentEvent: 1,
  supportedInterestRefundTypes: null,
  enableIncomeCapitalization: false,
  enableBuydownFees: false,
  allowPartialPeriodInterestCalculation: true,
  isEqualAmortization: false,
  loanScheduleType: 'Progressive',
  loanScheduleProcessingType: 'Horizontal',
  daysInYearType: 360,
  daysInYearCustomStrategy: 'FULL_LEAP_YEAR',
  daysInMonthType: 30,
  principalThresholdForLastInstallment: 5,
  canUseForTopup: false,
  isInterestRecalculationEnabled: false,
  disbursedAmountPercentageForDownPayment: 35,
  enableAutoRepaymentForDownPayment: true,
  delinquencyBucketId: null,
}

const HIDDEN_DEFAULTS: Record<TemplateProfile, HiddenDefaults> = {
  personal: PERSONAL_HIDDEN_DEFAULTS,
}

/** A copy of the template's hidden defaults, safe to change. */
export const hiddenDefaultsFor = (profile: TemplateProfile): HiddenDefaults =>
  structuredClone(HIDDEN_DEFAULTS[profile])

/**
 * The form a template opens with. Personal runs on the Progressive schedule,
 * which only the advanced payment allocation strategy works with, so the
 * strategy starts there as in the Angular wizard.
 */
export const initialStateFor = (_profile: TemplateProfile): FormState => ({
  ...INITIAL_FORM_STATE,
  transactionProcessingStrategyCode: ADVANCED_PAYMENT_ALLOCATION_STRATEGY,
})
