/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { GUARANTEE_FUNDS_FIELDS, type FormKey } from './formState'
import {
  SEMI_MONTHLY_FREQUENCY_TYPE,
  firstRepaymentDayOptions,
  secondRepaymentDayOptions,
} from './semiMonthly'

/**
 * The steps of the loan product template wizard and their fields, ported from
 * the Angular web app's `FORM_STEPS` (loan-product.config.ts), in its order.
 * Angular's list holds every field of the Classic form; this one holds the
 * fields a ported template can show, and grows with each template. Which of
 * them a template shows is decided per profile (`visibleFields`): the rest of
 * the form state is filled in by its hidden defaults.
 *
 * Fields carry no text. Their label is the translation key
 * `loanProductTemplates.fields.<key>`, and a static option's label is
 * `loanProductTemplates.options.<key>.<value>`.
 */

export type FieldType = 'text' | 'number' | 'select' | 'checkbox'

/** A list in the Fineract loan product template a select takes its options from. */
export type TemplateOptionSource =
  | 'currencyOptions'
  | 'transactionProcessingStrategyOptions'
  | 'delinquencyBucketOptions'
  | 'daysInYearCustomStrategyOptions'
  | 'preClosureInterestCalculationStrategyOptions'
  | 'rescheduleStrategyTypeOptions'
  | 'interestRecalculationCompoundingTypeOptions'
  | 'interestRecalculationFrequencyTypeOptions'
  | 'interestRecalculationNthDayTypeOptions'
  | 'interestRecalculationDayOfWeekTypeOptions'

export interface TemplateField {
  key: FormKey
  type: FieldType
  /** Required while the field is shown. */
  required?: boolean
  maxLength?: number
  /** Lowest number accepted. */
  min?: number
  /** Highest number accepted. */
  max?: number
  /** Decimal places accepted; 0 for whole numbers only. */
  decimals?: number
  options?: readonly (string | number)[]
  optionsFrom?: TemplateOptionSource
  /**
   * Counted in repayment periods: the repayment frequency says how long one
   * period is, so the field is shown with that unit.
   */
  countsRepaymentPeriods?: boolean
  /**
   * How the number of repayments limits the value, as Fineract checks it:
   * `below` it (a grace period) or `atMost` it (the interest free period).
   */
  repaymentsLimit?: 'below' | 'atMost'
}

export type StepId =
  | 'details'
  | 'currency'
  | 'terms'
  | 'settings'
  | 'paymentAllocation'
  | 'charges'
  | 'accounting'
  | 'review'

export type StepKind =
  | 'fields'
  | 'paymentAllocation'
  | 'charges'
  | 'accounting'
  | 'review'

export interface TemplateStep {
  id: StepId
  kind: StepKind
  fields: readonly TemplateField[]
}

/** Interest rate frequency ids: per month and per year. */
const INTEREST_RATE_FREQUENCIES = [2, 3]
/** Repayment frequency ids: days, weeks, semi-monthly and months. */
const REPAYMENT_FREQUENCIES = [0, 1, SEMI_MONTHLY_FREQUENCY_TYPE, 2]
/** Amortization ids: equal principal payments and equal installments. */
const AMORTIZATIONS = [0, 1]
/** Interest method ids: declining balance and flat. */
const INTEREST_METHODS = [0, 1]
/** Interest calculation period ids: daily and same as repayment period. */
const INTEREST_CALCULATION_PERIODS = [0, 1]
/** The schedule types, as the form holds them (`buildPayload` sends codes). */
const SCHEDULE_TYPES = ['Cumulative', 'Progressive']
/** The schedule processing types, as the form holds them. */
const PROCESSING_TYPES = ['Horizontal', 'Vertical']
/** Days in year ids: actual, 360, 364 and 365 days. */
const DAYS_IN_YEAR_TYPES = [1, 360, 364, 365]
/** Days in month ids: actual and 30 days. */
const DAYS_IN_MONTH_TYPES = [1, 30]
/** The largest whole number Fineract stores in an INT column. */
const FINERACT_INT_MAX = 2_147_483_647
/**
 * The largest whole number Fineract stores in a SMALLINT column: the number
 * of repayments, how often they fall, the recalculation intervals and the
 * days overdue before NPA. A larger one passes Fineract's checks but fails
 * when the product is saved. Grace periods are below the number of
 * repayments, so they stay within it too.
 */
const FINERACT_SMALLINT_MAX = 32_767
/**
 * The largest whole part of a guarantee percentage: its columns are
 * DECIMAL(19, 5), so 14 digits fit before the point. The other two guarantee
 * amounts are held below it by the sum rule.
 */
const FINERACT_GUARANTEE_MAX = 99_999_999_999_999
/**
 * The largest whole part of an amount in a DECIMAL(19, 6) column: the arrears
 * tolerance and the outstanding balance cap.
 */
const FINERACT_AMOUNT_MAX = 9_999_999_999_999
/** The fewest tranches a multi-disburse product takes, as in Angular. */
const MIN_TRANCHE_COUNT = 2

/** The days of the month a recalculation can fall on "on day", as in Classic. */
const RECALCULATION_DAYS_OF_MONTH = Array.from(
  { length: 28 },
  (_, index) => index + 1
)

/** The steps a template can have, with every field a ported template shows. */
export const TEMPLATE_STEPS: readonly TemplateStep[] = [
  {
    id: 'details',
    kind: 'fields',
    fields: [
      { key: 'name', type: 'text', required: true, maxLength: 100 },
      { key: 'shortName', type: 'text', required: true, maxLength: 4 },
      { key: 'externalId', type: 'text' },
    ],
  },
  {
    id: 'currency',
    kind: 'fields',
    fields: [
      {
        key: 'currencyCode',
        type: 'select',
        required: true,
        optionsFrom: 'currencyOptions',
      },
    ],
  },
  {
    id: 'terms',
    kind: 'fields',
    fields: [
      { key: 'principal', type: 'number', required: true, min: 1 },
      {
        key: 'numberOfRepayments',
        type: 'number',
        required: true,
        min: 1,
        max: FINERACT_SMALLINT_MAX,
        decimals: 0,
      },
      {
        key: 'interestRatePerPeriod',
        type: 'number',
        required: true,
        min: 0,
        decimals: 6,
      },
      {
        key: 'interestRateFrequencyType',
        type: 'select',
        required: true,
        options: INTEREST_RATE_FREQUENCIES,
      },
      {
        key: 'repaymentEvery',
        type: 'number',
        required: true,
        min: 1,
        max: FINERACT_SMALLINT_MAX,
        decimals: 0,
      },
      {
        key: 'repaymentFrequencyType',
        type: 'select',
        required: true,
        options: REPAYMENT_FREQUENCIES,
      },
      // Shown only on the semi-monthly frequency, where Fineract needs both
      {
        key: 'firstRepaymentDayOfMonth',
        type: 'select',
        required: true,
        options: firstRepaymentDayOptions(),
      },
      {
        key: 'secondRepaymentDayOfMonth',
        type: 'select',
        required: true,
        options: secondRepaymentDayOptions(null),
      },
    ],
  },
  {
    id: 'settings',
    kind: 'fields',
    fields: [
      {
        key: 'amortizationType',
        type: 'select',
        required: true,
        options: AMORTIZATIONS,
      },
      {
        key: 'interestType',
        type: 'select',
        required: true,
        options: INTEREST_METHODS,
      },
      // Shown only for "Same as repayment period", as in Classic
      { key: 'allowPartialPeriodInterestCalculation', type: 'checkbox' },
      { key: 'isEqualAmortization', type: 'checkbox' },
      {
        key: 'interestCalculationPeriodType',
        type: 'select',
        options: INTEREST_CALCULATION_PERIODS,
      },
      { key: 'loanScheduleType', type: 'select', options: SCHEDULE_TYPES },
      // The schedule type decides which strategies it offers
      {
        key: 'transactionProcessingStrategyCode',
        type: 'select',
        required: true,
        optionsFrom: 'transactionProcessingStrategyOptions',
      },
      // Shown only with the advanced payment allocation strategy
      {
        key: 'loanScheduleProcessingType',
        type: 'select',
        options: PROCESSING_TYPES,
      },
      {
        key: 'graceOnPrincipalPayment',
        type: 'number',
        min: 0,
        decimals: 0,
        countsRepaymentPeriods: true,
        repaymentsLimit: 'below',
      },
      {
        key: 'graceOnInterestPayment',
        type: 'number',
        min: 0,
        decimals: 0,
        countsRepaymentPeriods: true,
        repaymentsLimit: 'below',
      },
      {
        key: 'interestFreePeriod',
        type: 'number',
        min: 0,
        decimals: 0,
        countsRepaymentPeriods: true,
        repaymentsLimit: 'atMost',
      },
      { key: 'daysInYearType', type: 'select', options: DAYS_IN_YEAR_TYPES },
      // Shown only with the advanced strategy and actual days in year, the
      // only case Fineract takes it in
      {
        key: 'daysInYearCustomStrategy',
        type: 'select',
        required: true,
        optionsFrom: 'daysInYearCustomStrategyOptions',
      },
      { key: 'daysInMonthType', type: 'select', options: DAYS_IN_MONTH_TYPES },
      // Fineract takes 0 to 100 (LoanProductDataValidator); Angular only
      // checks the minimum
      {
        key: 'principalThresholdForLastInstallment',
        type: 'number',
        min: 0,
        max: 100,
      },
      { key: 'canUseForTopup', type: 'checkbox' },
      // Interest recalculation: each field below shows only while it is on,
      // and then by the frequencies it depends on (interestRecalculation.ts)
      { key: 'isInterestRecalculationEnabled', type: 'checkbox' },
      {
        key: 'preClosureInterestCalculationStrategy',
        type: 'select',
        required: true,
        optionsFrom: 'preClosureInterestCalculationStrategyOptions',
      },
      {
        key: 'rescheduleStrategyMethod',
        type: 'select',
        required: true,
        optionsFrom: 'rescheduleStrategyTypeOptions',
      },
      {
        key: 'interestRecalculationCompoundingMethod',
        type: 'select',
        required: true,
        optionsFrom: 'interestRecalculationCompoundingTypeOptions',
      },
      {
        key: 'recalculationCompoundingFrequencyType',
        type: 'select',
        required: true,
        optionsFrom: 'interestRecalculationFrequencyTypeOptions',
      },
      {
        key: 'recalculationCompoundingFrequencyInterval',
        type: 'number',
        required: true,
        min: 1,
        decimals: 0,
        max: FINERACT_SMALLINT_MAX,
      },
      {
        key: 'recalculationCompoundingFrequencyNthDayType',
        type: 'select',
        optionsFrom: 'interestRecalculationNthDayTypeOptions',
      },
      {
        key: 'recalculationCompoundingFrequencyDayOfWeekType',
        type: 'select',
        optionsFrom: 'interestRecalculationDayOfWeekTypeOptions',
      },
      {
        key: 'recalculationCompoundingFrequencyOnDayType',
        type: 'select',
        options: RECALCULATION_DAYS_OF_MONTH,
      },
      {
        key: 'recalculationRestFrequencyType',
        type: 'select',
        required: true,
        optionsFrom: 'interestRecalculationFrequencyTypeOptions',
      },
      {
        key: 'recalculationRestFrequencyInterval',
        type: 'number',
        required: true,
        min: 1,
        decimals: 0,
        max: FINERACT_SMALLINT_MAX,
      },
      {
        key: 'recalculationRestFrequencyNthDayType',
        type: 'select',
        optionsFrom: 'interestRecalculationNthDayTypeOptions',
      },
      {
        key: 'recalculationRestFrequencyDayOfWeekType',
        type: 'select',
        optionsFrom: 'interestRecalculationDayOfWeekTypeOptions',
      },
      {
        key: 'recalculationRestFrequencyOnDayType',
        type: 'select',
        options: RECALCULATION_DAYS_OF_MONTH,
      },
      { key: 'isArrearsBasedOnOriginalSchedule', type: 'checkbox' },
      // Progressive schedules only
      { key: 'disallowInterestCalculationOnPastDue', type: 'checkbox' },
      // Offers "None" (''), sent as null
      {
        key: 'delinquencyBucketId',
        type: 'select',
        optionsFrom: 'delinquencyBucketOptions',
      },
      { key: 'multiDisburseLoan', type: 'checkbox' },
      // Shown only while multi-disburse is on. Fineract takes any count above
      // 0; Angular sends 2 for less, as a multi-disburse loan needs two
      {
        key: 'maxTrancheCount',
        type: 'number',
        required: true,
        min: MIN_TRANCHE_COUNT,
        max: FINERACT_INT_MAX,
        decimals: 0,
      },
      // Multi-disburse on a Progressive schedule only
      { key: 'allowFullTermForTranche', type: 'checkbox' },
      // Fineract takes zero or more, with up to 6 decimals (arrearstolerance_amount)
      {
        key: 'inArrearsTolerance',
        type: 'number',
        min: 0,
        max: FINERACT_AMOUNT_MAX,
        decimals: 6,
      },
      {
        key: 'overdueDaysForNPA',
        type: 'number',
        required: true,
        min: 0,
        max: FINERACT_SMALLINT_MAX,
        decimals: 0,
      },
      { key: 'holdGuaranteeFunds', type: 'checkbox' },
      // Shown only while guarantee funds are held. Fineract refuses a mandatory
      // guarantee below the two minimums together, which the selectors check
      // (DECIMAL(19, 5) columns)
      {
        key: 'mandatoryGuarantee',
        type: 'number',
        required: true,
        min: 0,
        max: FINERACT_GUARANTEE_MAX,
        decimals: 5,
      },
      {
        key: 'minimumGuaranteeFromOwnFunds',
        type: 'number',
        min: 0,
        decimals: 5,
      },
      {
        key: 'minimumGuaranteeFromGuarantor',
        type: 'number',
        min: 0,
        decimals: 5,
      },
      // This and the next show only while multi-disburse is on. Blank is no cap;
      // Fineract refuses a disbursement that takes a loan above it
      // (max_outstanding_loan_balance)
      {
        key: 'outstandingLoanBalance',
        type: 'number',
        min: 0,
        max: FINERACT_AMOUNT_MAX,
        decimals: 6,
      },
      { key: 'disallowExpectedDisbursements', type: 'checkbox' },
      { key: 'enableDownPayment', type: 'checkbox' },
      // Fineract takes 1 to 100 with up to 6 decimals while down payment is on
      // (LoanProductDataValidator.validateDownPaymentPercentage)
      {
        key: 'disbursedAmountPercentageForDownPayment',
        type: 'number',
        required: true,
        min: 1,
        max: 100,
        decimals: 6,
      },
      { key: 'enableAutoRepaymentForDownPayment', type: 'checkbox' },
    ],
  },
  { id: 'paymentAllocation', kind: 'paymentAllocation', fields: [] },
  { id: 'charges', kind: 'charges', fields: [] },
  { id: 'accounting', kind: 'accounting', fields: [] },
  { id: 'review', kind: 'review', fields: [] },
]

/**
 * Fields only Custom/Advanced shows, ported from the Angular wizard's
 * `isCustomOnlyField`. A guided template shows one only by listing it among
 * its extra visible fields.
 */
export const CUSTOM_ONLY_FIELDS: ReadonlySet<FormKey> = new Set<FormKey>([
  'description',
  'startDate',
  'closeDate',
  'includeInBorrowerCycle',
  'digitsAfterDecimal',
  'inMultiplesOf',
  'installmentAmountInMultiplesOf',
  'useBorrowerCycle',
  'isLinkedToFloatingInterestRates',
  'allowApprovedDisbursedAmountsOverApplied',
  'overAppliedCalculationType',
  'overAppliedNumber',
  'minimumDaysBetweenDisbursalAndFirstRepayment',
  'interestRecognitionOnDisbursementDate',
  'repaymentStartDateType',
  'accountMovesOutOfNPAOnlyOnArrearsCompletion',
  'holdGuaranteeFunds',
  ...GUARANTEE_FUNDS_FIELDS,
  'outstandingLoanBalance',
  'disallowExpectedDisbursements',
  'allowAttributeOverrides.amortizationType',
  'allowAttributeOverrides.interestType',
  'allowAttributeOverrides.transactionProcessingStrategyCode',
  'allowAttributeOverrides.interestCalculationPeriodType',
  'allowAttributeOverrides.inArrearsTolerance',
  'allowAttributeOverrides.repaymentEvery',
  'allowAttributeOverrides.graceOnPrincipalAndInterestPayment',
  'allowAttributeOverrides.graceOnArrearsAgeing',
  'enableDownPayment',
  'disbursedAmountPercentageForDownPayment',
  'enableAutoRepaymentForDownPayment',
  'loanChargeOffBehaviour',
  'enableInstallmentLevelDelinquency',
  'enableIncomeCapitalization',
  'enableBuydownFees',
])
