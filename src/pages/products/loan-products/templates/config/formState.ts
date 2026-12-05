/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * The form state of the loan product template wizard: one flat object, ported
 * key for key from the Angular web app's `INITIAL_FORM_STATE`
 * (loan-product.config.ts). Keys and values stay as Angular has them, display
 * values such as 'Progressive' and dotted `allowAttributeOverrides.*` keys
 * included, so `buildPayload` produces the same request byte for byte.
 *
 * Angular's two UI-only charge helpers (`chargeName`, `overdueCharge`) are left
 * out: the React Charges step collects the charges as ids instead.
 */

export type FormValue = string | number | boolean | null

export const INITIAL_FORM_STATE = {
  name: '',
  shortName: '',
  externalId: '',
  description: '',
  startDate: '',
  closeDate: '',
  includeInBorrowerCycle: false,
  currencyCode: '',
  digitsAfterDecimal: 2,
  inMultiplesOf: 1,
  installmentAmountInMultiplesOf: 1,
  useBorrowerCycle: false,
  principal: '',
  numberOfRepayments: 12,
  interestRatePerPeriod: '',
  interestRateFrequencyType: 2,
  repaymentEvery: 1,
  repaymentFrequencyType: 2,
  firstRepaymentDayOfMonth: null,
  secondRepaymentDayOfMonth: null,
  isLinkedToFloatingInterestRates: false,
  allowApprovedDisbursedAmountsOverApplied: false,
  overAppliedCalculationType: '',
  overAppliedNumber: null,
  minimumDaysBetweenDisbursalAndFirstRepayment: 5,
  interestRecognitionOnDisbursementDate: false,
  repaymentStartDateType: 1,
  amortizationType: 1,
  interestType: 0,
  allowPartialPeriodInterestCalculation: true,
  isEqualAmortization: false,
  interestCalculationPeriodType: 1,
  loanScheduleType: 'Progressive',
  transactionProcessingStrategyCode:
    'interest-principal-penalties-fees-order-strategy',
  loanScheduleProcessingType: 'Horizontal',
  graceOnPrincipalPayment: 0,
  graceOnInterestPayment: 0,
  interestFreePeriod: 0,
  daysInYearType: 360,
  daysInYearCustomStrategy: 'FULL_LEAP_YEAR',
  daysInMonthType: 30,
  principalThresholdForLastInstallment: 5,
  canUseForTopup: false,
  isInterestRecalculationEnabled: false,
  // The interest recalculation family: sent only while recalculation is on
  preClosureInterestCalculationStrategy: '',
  rescheduleStrategyMethod: '',
  interestRecalculationCompoundingMethod: '',
  recalculationCompoundingFrequencyType: '',
  recalculationCompoundingFrequencyInterval: '',
  recalculationCompoundingFrequencyNthDayType: '',
  recalculationCompoundingFrequencyDayOfWeekType: '',
  recalculationCompoundingFrequencyOnDayType: '',
  recalculationRestFrequencyType: '',
  recalculationRestFrequencyInterval: '',
  recalculationRestFrequencyNthDayType: '',
  recalculationRestFrequencyDayOfWeekType: '',
  recalculationRestFrequencyOnDayType: '',
  isArrearsBasedOnOriginalSchedule: false,
  disallowInterestCalculationOnPastDue: false,
  delinquencyBucketId: '',
  canDefineInstallmentAmount: true,
  allowVariableInstallments: true,
  multiDisburseLoan: true,
  maxTrancheCount: 4,
  allowFullTermForTranche: false,
  inArrearsTolerance: 50,
  graceOnArrearsAgeing: 5,
  overdueDaysForNPA: 90,
  accountMovesOutOfNPAOnlyOnArrearsCompletion: true,
  holdGuaranteeFunds: false,
  // Sent only while guarantee funds are held
  mandatoryGuarantee: null,
  minimumGuaranteeFromOwnFunds: null,
  minimumGuaranteeFromGuarantor: null,
  outstandingLoanBalance: 100000,
  disallowExpectedDisbursements: true,
  'allowAttributeOverrides.amortizationType': true,
  'allowAttributeOverrides.interestType': true,
  'allowAttributeOverrides.transactionProcessingStrategyCode': true,
  'allowAttributeOverrides.interestCalculationPeriodType': true,
  'allowAttributeOverrides.inArrearsTolerance': true,
  'allowAttributeOverrides.repaymentEvery': true,
  'allowAttributeOverrides.graceOnPrincipalAndInterestPayment': true,
  'allowAttributeOverrides.graceOnArrearsAgeing': true,
  enableDownPayment: false,
  disbursedAmountPercentageForDownPayment: 35,
  enableAutoRepaymentForDownPayment: true,
  loanChargeOffBehaviour: 'REGULAR',
  enableInstallmentLevelDelinquency: false,
  useGlobalConfigForRepaymentEvent: true,
  dueDaysForRepaymentEvent: 1,
  overDueDaysForRepaymentEvent: 1,
  enableIncomeCapitalization: false,
  enableBuydownFees: false,
  accountingRule: 2,
} as const satisfies Record<string, FormValue>

export type FormKey = keyof typeof INITIAL_FORM_STATE

export type FormState = Record<FormKey, FormValue>

/** The interest recalculation fields, sent only while recalculation is on. */
export const INTEREST_RECALCULATION_FIELDS = [
  'preClosureInterestCalculationStrategy',
  'rescheduleStrategyMethod',
  'interestRecalculationCompoundingMethod',
  'recalculationCompoundingFrequencyType',
  'recalculationCompoundingFrequencyInterval',
  'recalculationCompoundingFrequencyNthDayType',
  'recalculationCompoundingFrequencyDayOfWeekType',
  'recalculationCompoundingFrequencyOnDayType',
  'recalculationRestFrequencyType',
  'recalculationRestFrequencyInterval',
  'recalculationRestFrequencyNthDayType',
  'recalculationRestFrequencyDayOfWeekType',
  'recalculationRestFrequencyOnDayType',
  'isArrearsBasedOnOriginalSchedule',
  'disallowInterestCalculationOnPastDue',
] as const satisfies readonly FormKey[]

/** The guarantee fields, sent only while guarantee funds are held. */
export const GUARANTEE_FUNDS_FIELDS = [
  'mandatoryGuarantee',
  'minimumGuaranteeFromOwnFunds',
  'minimumGuaranteeFromGuarantor',
] as const satisfies readonly FormKey[]
