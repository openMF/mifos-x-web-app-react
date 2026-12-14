/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { ADVANCED_PAYMENT_ALLOCATION_STRATEGY } from '../../loanScheduleRules'
import {
  INITIAL_FORM_STATE,
  type FormKey,
  type FormState,
  type FormValue,
} from './formState'

/**
 * The guided templates the wizard runs, named as their landing cards. Each
 * template PR adds its profile here, with its hidden defaults, extra visible
 * fields and starting values.
 */
export type TemplateProfile =
  | 'personal'
  | 'twoWheeler'
  | 'auto'
  | 'consumerDurable'

/**
 * The wizard's path segment for each template, as on the landing cards. Auto
 * and Consumer Durable open by path while their cards stay Upcoming: their
 * interest recalculation settings come with MXWAR-433.
 */
const PROFILE_ROUTES: Readonly<Record<string, TemplateProfile>> = {
  'personal-loan': 'personal',
  'two-wheeler-loan': 'twoWheeler',
  'auto-loan': 'auto',
  'consumer-durable-loan': 'consumerDurable',
}

/**
 * Whether the template pins the Progressive schedule and the advanced payment
 * allocation strategy, ported from Angular's `forcesProgressiveStack`. The
 * other templates let the user choose the schedule type.
 */
export const forcesProgressiveStack = (profile: TemplateProfile) =>
  profile === 'personal' || profile === 'twoWheeler'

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
  supportedFeeRefundTypes: null,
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

/**
 * Another template's hidden defaults, made as Angular's `hiddenDefaultsFor`
 * makes them: Personal's, with its own description, less the fields the
 * template shows.
 */
const hiddenDefaultsShowing = (
  description: string,
  shown: readonly FormKey[]
): HiddenDefaults =>
  Object.fromEntries(
    Object.entries({ ...PERSONAL_HIDDEN_DEFAULTS, description }).filter(
      ([key]) => !shown.includes(key as FormKey)
    )
  )

/**
 * The fields Auto and Consumer Durable show of Personal's hidden ones, ported
 * from Angular's `AUTO_VISIBLE_KEYS` and `CONSUMER_DURABLE_VISIBLE_KEYS`.
 * Their values come from the form: the fields this port has no control for
 * yet (floating rates, interest recalculation) keep the form's `false`.
 */
const SCHEDULE_CHOICE_FIELDS: readonly FormKey[] = [
  'allowPartialPeriodInterestCalculation',
  'isEqualAmortization',
  'loanScheduleType',
  'loanScheduleProcessingType',
  'daysInYearType',
  'daysInYearCustomStrategy',
  'daysInMonthType',
  'principalThresholdForLastInstallment',
  'isInterestRecalculationEnabled',
  'enableDownPayment',
  'disbursedAmountPercentageForDownPayment',
  'enableAutoRepaymentForDownPayment',
  'delinquencyBucketId',
]

const HIDDEN_DEFAULTS: Record<TemplateProfile, HiddenDefaults> = {
  personal: PERSONAL_HIDDEN_DEFAULTS,
  // Down payment itself stays forced on: off, the product is a personal loan
  twoWheeler: hiddenDefaultsShowing('Two Wheeler Loan Product', [
    'disbursedAmountPercentageForDownPayment',
    'delinquencyBucketId',
  ]),
  auto: hiddenDefaultsShowing('Auto Loan Product', [
    'isLinkedToFloatingInterestRates',
    ...SCHEDULE_CHOICE_FIELDS,
  ]),
  consumerDurable: hiddenDefaultsShowing('Consumer Durable Loan Product', [
    'canUseForTopup',
    ...SCHEDULE_CHOICE_FIELDS,
  ]),
}

/** A copy of the template's hidden defaults, safe to change. */
export const hiddenDefaultsFor = (profile: TemplateProfile): HiddenDefaults =>
  structuredClone(HIDDEN_DEFAULTS[profile])

/** The fields a template sends without showing them. */
export const hiddenFieldKeys = (
  profile: TemplateProfile
): ReadonlySet<string> => new Set(Object.keys(HIDDEN_DEFAULTS[profile]))

/**
 * Fields a template shows although Custom/Advanced owns them, ported from
 * Angular's `PROFILE_EXTRA_VISIBLE_FIELDS`.
 */
const DOWN_PAYMENT_FIELDS: readonly FormKey[] = [
  'enableDownPayment',
  'disbursedAmountPercentageForDownPayment',
  'enableAutoRepaymentForDownPayment',
]

const EXTRA_VISIBLE_FIELDS: Record<TemplateProfile, readonly FormKey[]> = {
  personal: [],
  twoWheeler: ['disbursedAmountPercentageForDownPayment'],
  auto: ['isLinkedToFloatingInterestRates', ...DOWN_PAYMENT_FIELDS],
  consumerDurable: DOWN_PAYMENT_FIELDS,
}

export const extraVisibleFieldsFor = (profile: TemplateProfile) =>
  EXTRA_VISIBLE_FIELDS[profile]

/**
 * Where Auto and Consumer Durable start: Progressive with the advanced
 * strategy, down payment on at 35 % repaid automatically, and 360/30 days.
 */
const SCHEDULE_CHOICE_START: Partial<FormState> = {
  loanScheduleType: 'Progressive',
  transactionProcessingStrategyCode: ADVANCED_PAYMENT_ALLOCATION_STRATEGY,
  loanScheduleProcessingType: 'Horizontal',
  enableDownPayment: true,
  disbursedAmountPercentageForDownPayment: 35,
  enableAutoRepaymentForDownPayment: true,
  daysInYearType: 360,
  daysInMonthType: 30,
}

/**
 * The values a template starts from, ported from Angular's
 * `PROFILE_INITIAL_OVERRIDES`. They win over the Fineract template's values.
 */
const INITIAL_OVERRIDES: Record<TemplateProfile, Partial<FormState>> = {
  personal: {},
  twoWheeler: {
    // A mid-range new two-wheeler on a standard 3-year EMI plan
    principal: 80000,
    numberOfRepayments: 36,
    interestRatePerPeriod: 14,
    // Per year, as the product is quoted and sold
    interestRateFrequencyType: 3,
    // Down payment is the product's defining feature; 20% is about 80% LTV
    enableDownPayment: true,
    disbursedAmountPercentageForDownPayment: 20,
  },
  auto: SCHEDULE_CHOICE_START,
  consumerDurable: SCHEDULE_CHOICE_START,
}

export const initialOverridesFor = (profile: TemplateProfile) =>
  INITIAL_OVERRIDES[profile]

/**
 * The form a template opens with. Every template starts on the Progressive
 * schedule, which only the advanced payment allocation strategy works with,
 * so the strategy starts there as in the Angular wizard.
 */
export const initialStateFor = (profile: TemplateProfile): FormState => ({
  ...INITIAL_FORM_STATE,
  ...INITIAL_OVERRIDES[profile],
  transactionProcessingStrategyCode: ADVANCED_PAYMENT_ALLOCATION_STRATEGY,
})
