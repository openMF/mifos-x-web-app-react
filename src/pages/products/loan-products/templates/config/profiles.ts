/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { ADVANCED_PAYMENT_ALLOCATION_STRATEGY } from '../../loanScheduleRules'
import {
  GUARANTEE_FUNDS_FIELDS,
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
  | 'education'
  | 'agriculture'
  | 'gold'
  | 'loanAgainstSecurities'
  | 'home'
  | 'mortgage'
  | 'jlg'

/** The wizard's path segment for each template, as on the landing cards. */
const PROFILE_ROUTES: Readonly<Record<string, TemplateProfile>> = {
  'personal-loan': 'personal',
  'two-wheeler-loan': 'twoWheeler',
  'auto-loan': 'auto',
  'consumer-durable-loan': 'consumerDurable',
  'education-loan': 'education',
  'agriculture-loan': 'agriculture',
  'gold-loan': 'gold',
  'loan-against-securities': 'loanAgainstSecurities',
  'home-loan': 'home',
  'mortgage-loan': 'mortgage',
  'jlg-loan': 'jlg',
}

/**
 * Whether the template pins the Progressive schedule and the advanced payment
 * allocation strategy, ported from Angular's `forcesProgressiveStack`. Auto
 * and Consumer Durable let the user choose the schedule type; Education and
 * Agriculture pin the Cumulative one in their hidden defaults.
 */
export const forcesProgressiveStack = (profile: TemplateProfile) =>
  profile === 'personal' || profile === 'twoWheeler'

/**
 * Whether the request carries the multi-disburse fields, ported from
 * Angular's `sendsMultiDisburseFields`. Education disburses in tranches paid to
 * the institution each semester, Home and Mortgage as a property is built or
 * paid for; the other templates leave the fields out.
 */
export const sendsMultiDisburseFields = (profile: TemplateProfile) =>
  profile === 'education' || sendsOutstandingLoanBalance(profile)

/**
 * Whether the request carries the balance cap, ported from Angular's
 * `sendsOutstandingLoanBalance`: only Home and Mortgage show it. The others
 * hold the form's 100000, which none of them wants as a cap.
 */
export const sendsOutstandingLoanBalance = (profile: TemplateProfile) =>
  profile === 'home' || profile === 'mortgage'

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
 * makes them: Personal's, with its own description and pinned values, less
 * the fields the template shows.
 */
const hiddenDefaultsShowing = (
  description: string,
  shown: readonly string[],
  pinned: Partial<Record<FormKey, FormValue>> = {}
): HiddenDefaults =>
  Object.fromEntries(
    Object.entries({
      ...PERSONAL_HIDDEN_DEFAULTS,
      description,
      ...pinned,
    }).filter(([key]) => !shown.includes(key))
  )

/**
 * The fields Auto and Consumer Durable show of Personal's hidden ones, ported
 * from Angular's `AUTO_VISIBLE_KEYS` and `CONSUMER_DURABLE_VISIBLE_KEYS`.
 * Their values come from the form: floating rates, which this port has no
 * control for yet, keep the form's `false`.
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

/**
 * The fields Home and Mortgage show of Personal's hidden ones, ported from
 * Angular's `HOME_VISIBLE_KEYS`: the schedule choice, interest recalculation,
 * the guarantee funds and the multi-disburse block. The two templates differ
 * only in their description, as collateral is recorded on the loan account.
 */
const PROPERTY_LOAN_FIELDS: readonly FormKey[] = [
  'isLinkedToFloatingInterestRates',
  'allowPartialPeriodInterestCalculation',
  'isEqualAmortization',
  'loanScheduleType',
  'loanScheduleProcessingType',
  'daysInYearType',
  'daysInYearCustomStrategy',
  'daysInMonthType',
  'principalThresholdForLastInstallment',
  'holdGuaranteeFunds',
  'isInterestRecalculationEnabled',
  'multiDisburseLoan',
  'maxTrancheCount',
  'outstandingLoanBalance',
  'disallowExpectedDisbursements',
  'allowFullTermForTranche',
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
  // The Cumulative schedule: Fineract's Progressive one ignores grace, and the
  // principal moratorium is what an education loan is about. Daily interest
  // lets Fineract take the semester tranches.
  education: hiddenDefaultsShowing(
    'Education Loan Product',
    ['maxTrancheCount', 'delinquencyBucketId'],
    {
      enableDownPayment: false,
      // Follow-on funding for higher studies
      canUseForTopup: true,
      // The first installment a month after the first tranche
      minimumDaysBetweenDisbursalAndFirstRepayment: 30,
      loanScheduleType: 'Cumulative',
      transactionProcessingStrategyCode: 'mifos-standard-strategy',
      interestCalculationPeriodType: 0,
      // Declining balance with equal installments after the moratorium
      interestType: 0,
      amortizationType: 1,
      // Interest runs from day one; the two grace fields are the moratorium
      interestFreePeriod: 0,
    }
  ),
  // One bullet repayment at harvest, on the Cumulative schedule with flat
  // interest, clearing principal first
  agriculture: hiddenDefaultsShowing(
    'Agriculture Loan Product',
    ['overdueDaysForNPA', 'delinquencyBucketId'],
    {
      enableDownPayment: false,
      loanScheduleType: 'Cumulative',
      transactionProcessingStrategyCode:
        'principal-interest-penalties-fees-order-strategy',
      interestType: 1,
      amortizationType: 1,
      interestCalculationPeriodType: 1,
      // A single installment leaves nothing to defer: Fineract wants grace
      // below the number of repayments
      graceOnPrincipalPayment: 0,
      graceOnInterestPayment: 0,
      interestFreePeriod: 0,
      // Harvest proceeds take weeks to arrive
      graceOnArrearsAgeing: 30,
      inArrearsTolerance: 100,
      canDefineInstallmentAmount: false,
    }
  ),
  // Gold keeps the schedule choice, the guarantee funds and the arrears
  // tolerance, ported from Angular's `GOLD_VISIBLE_KEYS`. A pledge is paid out
  // once and quoted at a fixed rate: no tranches, no recalculation, no
  // floating rates.
  gold: hiddenDefaultsShowing(
    'Gold Loan Product',
    [
      'allowPartialPeriodInterestCalculation',
      'isEqualAmortization',
      'loanScheduleType',
      'loanScheduleProcessingType',
      'inArrearsTolerance',
      'daysInYearType',
      'daysInYearCustomStrategy',
      'daysInMonthType',
      'principalThresholdForLastInstallment',
      'holdGuaranteeFunds',
      'delinquencyBucketId',
    ],
    {
      multiDisburseLoan: false,
      isInterestRecalculationEnabled: false,
      isLinkedToFloatingInterestRates: false,
    }
  ),
  // Loan vs Securities, from Angular's `LOAN_AGAINST_SECURITIES_VISIBLE_KEYS`:
  // Gold's schedule choice and guarantee funds, with interest recalculation
  // and no arrears tolerance
  loanAgainstSecurities: hiddenDefaultsShowing(
    'Loan vs Securities / FD Product',
    [
      'isLinkedToFloatingInterestRates',
      'allowPartialPeriodInterestCalculation',
      'isEqualAmortization',
      'loanScheduleType',
      'loanScheduleProcessingType',
      'daysInYearType',
      'daysInYearCustomStrategy',
      'daysInMonthType',
      'principalThresholdForLastInstallment',
      'holdGuaranteeFunds',
      'isInterestRecalculationEnabled',
      'delinquencyBucketId',
    ]
  ),
  home: hiddenDefaultsShowing('Home Loan Product', PROPERTY_LOAN_FIELDS),
  mortgage: hiddenDefaultsShowing(
    'Mortgage Loan Product',
    PROPERTY_LOAN_FIELDS
  ),
  // JLG, from Angular's `JLG_VISIBLE_KEYS`: the schedule choice, and terms that
  // grow with each loan a group member repays. The variations are the loan
  // cycle step's to send. No down payment and no floating rates.
  jlg: hiddenDefaultsShowing(
    'JLG Loan Product',
    [
      'includeInBorrowerCycle',
      'useBorrowerCycle',
      'principalVariationsForBorrowerCycle',
      'numberOfRepaymentVariationsForBorrowerCycle',
      'interestRateVariationsForBorrowerCycle',
      'allowPartialPeriodInterestCalculation',
      'isEqualAmortization',
      'loanScheduleType',
      'loanScheduleProcessingType',
      'daysInYearType',
      'daysInYearCustomStrategy',
      'daysInMonthType',
      'principalThresholdForLastInstallment',
      'isInterestRecalculationEnabled',
      'delinquencyBucketId',
    ],
    { enableDownPayment: false }
  ),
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

/** Home and Mortgage's extra fields: the guarantee and the tranche settings. */
const PROPERTY_LOAN_EXTRA_FIELDS: readonly FormKey[] = [
  'isLinkedToFloatingInterestRates',
  'holdGuaranteeFunds',
  ...GUARANTEE_FUNDS_FIELDS,
  'outstandingLoanBalance',
  'disallowExpectedDisbursements',
]

const EXTRA_VISIBLE_FIELDS: Record<TemplateProfile, readonly FormKey[]> = {
  personal: [],
  twoWheeler: ['disbursedAmountPercentageForDownPayment'],
  auto: ['isLinkedToFloatingInterestRates', ...DOWN_PAYMENT_FIELDS],
  consumerDurable: DOWN_PAYMENT_FIELDS,
  education: [],
  agriculture: [],
  gold: ['holdGuaranteeFunds', ...GUARANTEE_FUNDS_FIELDS],
  loanAgainstSecurities: [
    'isLinkedToFloatingInterestRates',
    'holdGuaranteeFunds',
    ...GUARANTEE_FUNDS_FIELDS,
  ],
  home: PROPERTY_LOAN_EXTRA_FIELDS,
  mortgage: PROPERTY_LOAN_EXTRA_FIELDS,
  jlg: ['includeInBorrowerCycle', 'useBorrowerCycle'],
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
 * Where Gold, Loan vs Securities and JLG start: Progressive with the advanced
 * strategy and 360/30 days. None seeds a ticket size, rate or tenure.
 */
const PROGRESSIVE_START: Partial<FormState> = {
  loanScheduleType: 'Progressive',
  transactionProcessingStrategyCode: ADVANCED_PAYMENT_ALLOCATION_STRATEGY,
  loanScheduleProcessingType: 'Horizontal',
  daysInYearType: 360,
  daysInMonthType: 30,
}

/**
 * Where Home and Mortgage start: as the other secured templates, paid out in
 * up to 4 tranches with a balance cap.
 */
const PROPERTY_LOAN_START: Partial<FormState> = {
  ...PROGRESSIVE_START,
  multiDisburseLoan: true,
  maxTrancheCount: 4,
  outstandingLoanBalance: 100000,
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
  education: {
    // A domestic education loan repaid over 10 years after the moratorium
    principal: 500000,
    numberOfRepayments: 120,
    interestRatePerPeriod: 10.5,
    interestRateFrequencyType: 3,
    // About a 2-year course and a buffer, in monthly periods
    graceOnPrincipalPayment: 24,
    // One tranche a semester for a 4-year course
    maxTrancheCount: 8,
    loanScheduleType: 'Cumulative',
    transactionProcessingStrategyCode: 'mifos-standard-strategy',
  },
  agriculture: {
    principal: 100000,
    // The bullet: one repayment at the end of a 12-month crop cycle
    numberOfRepayments: 1,
    repaymentEvery: 12,
    interestRatePerPeriod: 7,
    interestRateFrequencyType: 3,
    // About one crop season
    overdueDaysForNPA: 180,
    loanScheduleType: 'Cumulative',
    transactionProcessingStrategyCode:
      'principal-interest-penalties-fees-order-strategy',
  },
  // The form's multi-disburse value is Gold's pinned false, as in Angular
  gold: { ...PROGRESSIVE_START, multiDisburseLoan: false },
  loanAgainstSecurities: PROGRESSIVE_START,
  home: PROPERTY_LOAN_START,
  mortgage: PROPERTY_LOAN_START,
  // Every loan counts toward the borrower's cycle, and the terms follow it
  jlg: {
    ...PROGRESSIVE_START,
    useBorrowerCycle: true,
    includeInBorrowerCycle: true,
  },
}

export const initialOverridesFor = (profile: TemplateProfile) =>
  INITIAL_OVERRIDES[profile]

/**
 * The form a template opens with. The form starts on the Progressive
 * schedule, which only the advanced payment allocation strategy works with,
 * so the strategy starts there as in the Angular wizard, unless the template
 * starts from a strategy of its own.
 */
export const initialStateFor = (profile: TemplateProfile): FormState => ({
  ...INITIAL_FORM_STATE,
  transactionProcessingStrategyCode: ADVANCED_PAYMENT_ALLOCATION_STRATEGY,
  ...INITIAL_OVERRIDES[profile],
})
