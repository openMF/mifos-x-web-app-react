/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import { ADVANCED_PAYMENT_ALLOCATION_STRATEGY as ADVANCED } from '../../loanScheduleRules'
import {
  GUARANTEE_FUNDS_FIELDS,
  INITIAL_FORM_STATE,
  INTEREST_RECALCULATION_FIELDS,
  type FormState,
} from '../config/formState'
import { buildPayload } from '../config/payload'
import { initialStateFor, initialOverridesFor } from '../config/profiles'
// The default fields of a real Fineract loan product template
import template from './fixtures/loanProductTemplateDefaults.json'
// What the Angular web app's buildPayload returns for each `state`. The states
// leave out Angular's UI-only charge helpers (chargeName, overdueCharge), which
// React does not have and Angular deletes before sending.
import wizardDefaults from './fixtures/personal-wizard-defaults.json'
import semiMonthly from './fixtures/personal-semi-monthly.json'
import edgeValues from './fixtures/personal-edge-values.json'
import twoWheelerDefaults from './fixtures/two-wheeler-wizard-defaults.json'
import twoWheelerEdited from './fixtures/two-wheeler-edited.json'
import twoWheelerSemiMonthly from './fixtures/two-wheeler-semi-monthly.json'
import autoDefaults from './fixtures/auto-wizard-defaults.json'
import autoCumulative from './fixtures/auto-cumulative.json'
import autoDownPaymentOff from './fixtures/auto-down-payment-off.json'
import autoActualDays from './fixtures/auto-actual-days.json'
import autoCumulativeActualDays from './fixtures/auto-cumulative-actual-days.json'
import autoEdited from './fixtures/auto-edited.json'
import consumerDurableDefaults from './fixtures/consumer-durable-wizard-defaults.json'
import consumerDurableCumulative from './fixtures/consumer-durable-cumulative.json'
import consumerDurableEdited from './fixtures/consumer-durable-edited.json'
import autoRecalculationDefaults from './fixtures/auto-recalculation-defaults.json'
import autoRecalculationMonthlyOnDay from './fixtures/auto-recalculation-monthly-on-day.json'
import consumerDurableRecalculationCumulative from './fixtures/consumer-durable-recalculation-cumulative.json'
import educationDefaults from './fixtures/education-wizard-defaults.json'
import educationEdited from './fixtures/education-edited.json'
import agricultureDefaults from './fixtures/agriculture-wizard-defaults.json'
import agricultureEdited from './fixtures/agriculture-edited.json'
import goldDefaults from './fixtures/gold-wizard-defaults.json'
import goldGuarantee from './fixtures/gold-guarantee.json'
import goldBlankMinimums from './fixtures/gold-guarantee-blank-minimums.json'
import goldGuaranteeOff from './fixtures/gold-guarantee-off-with-values.json'
import securitiesDefaults from './fixtures/loan-against-securities-wizard-defaults.json'
import securitiesRecalculation from './fixtures/loan-against-securities-recalculation-guarantee.json'
import homeDefaults from './fixtures/home-wizard-defaults.json'
import homeTranches from './fixtures/home-tranches-edited.json'
import homeOneDisbursement from './fixtures/home-multi-disburse-off.json'
import homeCumulative from './fixtures/home-cumulative.json'
import mortgageDefaults from './fixtures/mortgage-wizard-defaults.json'
import mortgageRecalculation from './fixtures/mortgage-recalculation-guarantee.json'
import jlgDefaults from './fixtures/jlg-wizard-defaults.json'
import jlgCycleOff from './fixtures/jlg-loan-cycle-off.json'
import jlgCumulative from './fixtures/jlg-cumulative.json'

/** A template in the shape Angular's own tests use: options as `{ id }`. */
const ANGULAR_SPEC_TEMPLATE = {
  currencyCode: { id: 'INR' },
  digitsAfterDecimal: { id: 2 },
  inMultiplesOf: { id: 1 },
  installmentAmountInMultiplesOf: { id: 10 },
  amortizationType: { id: 1 },
  interestType: { id: 0 },
  interestCalculationPeriodType: { id: 1 },
  repaymentFrequencyType: { id: 2 },
  interestRateFrequencyType: { id: 2 },
  repaymentStartDateType: { id: 1 },
  accountingRule: { id: 2 },
  daysInMonthType: { id: 30 },
  daysInYearType: { id: 360 },
  loanScheduleType: { value: 'Progressive' },
  loanScheduleProcessingType: { value: 'Horizontal' },
  transactionProcessingStrategyCode: {
    value: 'interest-principal-penalties-fees-order-strategy',
  },
}

const personal = (changes: Partial<FormState> = {}): FormState => ({
  ...initialStateFor('personal'),
  name: 'Personal Loan',
  shortName: 'PL1',
  currencyCode: 'INR',
  principal: 50000,
  interestRatePerPeriod: 12,
  ...changes,
})

describe('buildPayload for Personal Loan, against the Angular web app', () => {
  it.each([
    ['the wizard defaults', wizardDefaults],
    ['a semi-monthly frequency', semiMonthly],
    ['edge values', edgeValues],
  ])('matches Angular for %s', (_case, golden) => {
    expect(
      buildPayload(golden.state as FormState, 'personal', template)
    ).toEqual(golden.payload)
  })

  // Angular's own golden test, input and expected object unchanged. Its form
  // holds the standard strategy, and Angular keeps it next to a Progressive
  // schedule, a pair Fineract refuses. The port sends the advanced strategy
  // instead, and with it the charge-off behaviour: the only two differences.
  it('matches Angular’s golden payload for an untouched form, but for the strategy', () => {
    const state: FormState = {
      ...INITIAL_FORM_STATE,
      name: 'Personal Loan – Standard',
      shortName: 'PLS',
      currencyCode: 'INR',
      principal: 50000,
      interestRatePerPeriod: 12,
    }

    const angular = {
      name: 'Personal Loan – Standard',
      shortName: 'PLS',
      externalId: '',
      description: 'Personal Loan Product',
      startDate: '',
      closeDate: '',
      includeInBorrowerCycle: true,
      currencyCode: 'INR',
      digitsAfterDecimal: 2,
      inMultiplesOf: 1,
      installmentAmountInMultiplesOf: 1,
      useBorrowerCycle: false,
      principal: 50000,
      numberOfRepayments: 12,
      interestRatePerPeriod: 12,
      interestRateFrequencyType: 2,
      repaymentEvery: 1,
      repaymentFrequencyType: 2,
      isLinkedToFloatingInterestRates: false,
      allowApprovedDisbursedAmountsOverApplied: false,
      overAppliedCalculationType: null,
      overAppliedNumber: null,
      minimumDaysBetweenDisbursalAndFirstRepayment: 5,
      interestRecognitionOnDisbursementDate: false,
      repaymentStartDateType: 1,
      amortizationType: 1,
      interestType: 0,
      isEqualAmortization: false,
      interestCalculationPeriodType: 1,
      loanScheduleType: 'PROGRESSIVE',
      transactionProcessingStrategyCode:
        'interest-principal-penalties-fees-order-strategy',
      loanScheduleProcessingType: 'HORIZONTAL',
      graceOnPrincipalPayment: 0,
      graceOnInterestPayment: 0,
      graceOnInterestCharged: 0,
      daysInYearType: 360,
      daysInMonthType: 30,
      principalThresholdForLastInstallment: 5,
      canUseForTopup: false,
      isInterestRecalculationEnabled: false,
      delinquencyBucketId: null,
      canDefineInstallmentAmount: true,
      inArrearsTolerance: 50,
      graceOnArrearsAgeing: 5,
      overdueDaysForNPA: 90,
      accountMovesOutOfNPAOnlyOnArrearsCompletion: true,
      holdGuaranteeFunds: false,
      enableDownPayment: true,
      disbursedAmountPercentageForDownPayment: 35,
      enableAutoRepaymentForDownPayment: true,
      enableInstallmentLevelDelinquency: false,
      dueDaysForRepaymentEvent: 1,
      overDueDaysForRepaymentEvent: 1,
      enableIncomeCapitalization: false,
      enableBuyDownFee: false,
      accountingRule: 2,
      principalVariationsForBorrowerCycle: [],
      numberOfRepaymentVariationsForBorrowerCycle: [],
      interestRateVariationsForBorrowerCycle: [],
      charges: [],
      allowAttributeOverrides: {
        amortizationType: true,
        interestType: true,
        transactionProcessingStrategyCode: true,
        interestCalculationPeriodType: true,
        inArrearsTolerance: true,
        repaymentEvery: true,
        graceOnPrincipalAndInterestPayment: true,
        graceOnArrearsAgeing: true,
      },
    }

    expect(buildPayload(state, 'personal', ANGULAR_SPEC_TEMPLATE)).toEqual({
      ...angular,
      transactionProcessingStrategyCode: ADVANCED,
      chargeOffBehaviour: 'REGULAR',
    })
  })
})

describe('buildPayload for Personal Loan', () => {
  it('removes the hidden defaults Fineract does not take for Personal', () => {
    const payload = buildPayload(
      personal({
        interestFreePeriod: 6,
        enableBuydownFees: true,
        dueDaysForRepaymentEvent: 3,
        overDueDaysForRepaymentEvent: 5,
      }),
      'personal',
      ANGULAR_SPEC_TEMPLATE
    )

    expect(payload.interestFreePeriod).toBeUndefined()
    // The visible interest free period is sent, under Fineract's name
    expect(payload.graceOnInterestCharged).toBe(6)
    for (const field of [
      'allowVariableInstallments',
      'multiDisburseLoan',
      'maxTrancheCount',
      'outstandingLoanBalance',
      'supportedInterestRefundTypes',
      'useGlobalConfigForRepaymentEvent',
      'daysInYearCustomStrategy',
    ]) {
      expect(payload, field).not.toHaveProperty(field)
    }
    // Hidden defaults win over the form
    expect(payload.enableBuyDownFee).toBe(false)
    expect(payload.dueDaysForRepaymentEvent).toBe(1)
    expect(payload.overDueDaysForRepaymentEvent).toBe(1)
    expect(payload.loanScheduleType).toBe('PROGRESSIVE')
    expect(payload.currencyCode).toBe('INR')
  })

  // Fineract takes both lists as codes (LoanProductAssembler reads strings)
  it.each(['supportedInterestRefundTypes', 'supportedFeeRefundTypes'])(
    'sends the template’s %s as codes',
    field => {
      const payload = buildPayload(personal(), 'personal', {
        ...ANGULAR_SPEC_TEMPLATE,
        [field]: [
          { id: 'MERCHANT_ISSUED_REFUND', value: 'Merchant issued refund' },
          'PAYOUT_REFUND',
        ],
      })

      expect(payload[field]).toEqual([
        'MERCHANT_ISSUED_REFUND',
        'PAYOUT_REFUND',
      ])
      expect(payload.chargeOffBehaviour).toBe('REGULAR')
    }
  )

  it.each(['supportedInterestRefundTypes', 'supportedFeeRefundTypes'])(
    'sends no %s when the template has none',
    field => {
      const payload = buildPayload(personal(), 'personal', {
        ...ANGULAR_SPEC_TEMPLATE,
        [field]: [],
      })

      expect(payload).not.toHaveProperty(field)
    }
  )

  it.each(['', 'mifos-standard-strategy'])(
    'sends the advanced strategy, which Progressive needs, for a form strategy of %j',
    strategy => {
      const payload = buildPayload(
        personal({ transactionProcessingStrategyCode: strategy }),
        'personal',
        { transactionProcessingStrategyCode: { id: 'mifos-standard-strategy' } }
      )

      expect(payload.loanScheduleType).toBe('PROGRESSIVE')
      expect(payload.transactionProcessingStrategyCode).toBe(ADVANCED)
    }
  )

  it('keeps the down payment fields (Personal always has down payment on)', () => {
    const payload = buildPayload(personal(), 'personal')

    expect(payload.enableDownPayment).toBe(true)
    expect(payload.disbursedAmountPercentageForDownPayment).toBe(35)
    expect(payload.enableAutoRepaymentForDownPayment).toBe(true)
  })

  it('sends each charge once', () => {
    expect(
      buildPayload(personal(), 'personal', undefined, [10, 10, 11]).charges
    ).toEqual([{ id: 10 }, { id: 11 }])
  })

  it('drops a grace period as long as the loan or longer', () => {
    const payload = buildPayload(
      personal({
        numberOfRepayments: 6,
        graceOnPrincipalPayment: 6,
        graceOnInterestPayment: 5,
      }),
      'personal'
    )

    expect(payload).not.toHaveProperty('graceOnPrincipalPayment')
    expect(payload.graceOnInterestPayment).toBe(5)
  })

  it('never sends the custom days in year strategy, even for ACTUAL days', () => {
    const payload = buildPayload(
      personal({
        daysInYearType: 1,
        transactionProcessingStrategyCode: ADVANCED,
      }),
      'personal'
    )

    expect(payload).not.toHaveProperty('daysInYearCustomStrategy')
  })

  it('sends neither the guarantee nor the interest recalculation fields', () => {
    const payload = buildPayload(
      personal({
        mandatoryGuarantee: 10,
        preClosureInterestCalculationStrategy: 1,
        isArrearsBasedOnOriginalSchedule: true,
      }),
      'personal'
    )

    expect(payload).not.toHaveProperty('mandatoryGuarantee')
    expect(payload).not.toHaveProperty('preClosureInterestCalculationStrategy')
    expect(payload).not.toHaveProperty('isArrearsBasedOnOriginalSchedule')
  })

  it('sends an installment multiple of 1', () => {
    expect(
      buildPayload(personal(), 'personal').installmentAmountInMultiplesOf
    ).toBe(1)
  })

  it('does not change the state it is given', () => {
    const state = personal()
    const copy = structuredClone(state)

    buildPayload(state, 'personal', template)

    expect(state).toEqual(copy)
  })
})

describe('buildPayload with a semi-monthly frequency', () => {
  const SEMI_MONTHLY = 6

  it('keeps both days and sends repaid every as 1', () => {
    const payload = buildPayload(
      personal({
        repaymentFrequencyType: SEMI_MONTHLY,
        repaymentEvery: 3,
        firstRepaymentDayOfMonth: 10,
        secondRepaymentDayOfMonth: 25,
      }),
      'personal'
    )

    expect(payload.repaymentFrequencyType).toBe(SEMI_MONTHLY)
    expect(payload.repaymentEvery).toBe(1)
    expect(payload.firstRepaymentDayOfMonth).toBe(10)
    expect(payload.secondRepaymentDayOfMonth).toBe(25)
  })

  // The builder only drops an incomplete pair; the wizard requires both days
  // while the frequency is semi-monthly, so it never submits one
  it('never sends only one of the two days', () => {
    const payload = buildPayload(
      personal({
        repaymentFrequencyType: SEMI_MONTHLY,
        firstRepaymentDayOfMonth: 10,
      }),
      'personal'
    )

    expect(payload).not.toHaveProperty('firstRepaymentDayOfMonth')
    expect(payload).not.toHaveProperty('secondRepaymentDayOfMonth')
  })

  it('drops both days for any other frequency, including stale values', () => {
    const payload = buildPayload(
      personal({
        repaymentFrequencyType: 2,
        repaymentEvery: 3,
        firstRepaymentDayOfMonth: 10,
        secondRepaymentDayOfMonth: 25,
      }),
      'personal'
    )

    expect(payload.repaymentEvery).toBe(3)
    expect(payload).not.toHaveProperty('firstRepaymentDayOfMonth')
    expect(payload).not.toHaveProperty('secondRepaymentDayOfMonth')
  })

  it('never sends blank days', () => {
    const payload = buildPayload(
      personal({ repaymentFrequencyType: 2 }),
      'personal'
    )

    expect(payload).not.toHaveProperty('firstRepaymentDayOfMonth')
    expect(payload).not.toHaveProperty('secondRepaymentDayOfMonth')
  })
})

describe('buildPayload for Two Wheeler Loan, against the Angular web app', () => {
  it.each([
    ['the wizard defaults', twoWheelerDefaults],
    ['an edited down payment and bucket', twoWheelerEdited],
    ['a semi-monthly frequency', twoWheelerSemiMonthly],
  ])('matches Angular for %s', (_case, golden) => {
    expect(
      buildPayload(golden.state as FormState, 'twoWheeler', template)
    ).toEqual(golden.payload)
  })

  // Angular's own golden test for Two Wheeler, input and expected object
  // unchanged: its form already holds the advanced strategy
  it('matches Angular’s golden payload for an untouched form', () => {
    const state: FormState = {
      ...INITIAL_FORM_STATE,
      ...initialOverridesFor('twoWheeler'),
      name: 'Two Wheeler Loan – Standard',
      shortName: 'TWL',
      currencyCode: 'INR',
      transactionProcessingStrategyCode: ADVANCED,
    }

    expect(buildPayload(state, 'twoWheeler')).toEqual({
      name: 'Two Wheeler Loan – Standard',
      shortName: 'TWL',
      externalId: '',
      description: 'Two Wheeler Loan Product',
      startDate: '',
      closeDate: '',
      includeInBorrowerCycle: true,
      currencyCode: 'INR',
      digitsAfterDecimal: 2,
      inMultiplesOf: 1,
      installmentAmountInMultiplesOf: 1,
      useBorrowerCycle: false,
      principal: 80000,
      numberOfRepayments: 36,
      interestRatePerPeriod: 14,
      interestRateFrequencyType: 3,
      repaymentEvery: 1,
      repaymentFrequencyType: 2,
      isLinkedToFloatingInterestRates: false,
      allowApprovedDisbursedAmountsOverApplied: false,
      overAppliedCalculationType: null,
      overAppliedNumber: null,
      minimumDaysBetweenDisbursalAndFirstRepayment: 5,
      interestRecognitionOnDisbursementDate: false,
      repaymentStartDateType: 1,
      amortizationType: 1,
      interestType: 0,
      isEqualAmortization: false,
      interestCalculationPeriodType: 1,
      loanScheduleType: 'PROGRESSIVE',
      transactionProcessingStrategyCode: ADVANCED,
      loanScheduleProcessingType: 'HORIZONTAL',
      graceOnPrincipalPayment: 0,
      graceOnInterestPayment: 0,
      graceOnInterestCharged: 0,
      daysInYearType: 360,
      daysInMonthType: 30,
      principalThresholdForLastInstallment: 5,
      canUseForTopup: false,
      isInterestRecalculationEnabled: false,
      delinquencyBucketId: null,
      canDefineInstallmentAmount: true,
      inArrearsTolerance: 50,
      graceOnArrearsAgeing: 5,
      overdueDaysForNPA: 90,
      accountMovesOutOfNPAOnlyOnArrearsCompletion: true,
      holdGuaranteeFunds: false,
      enableDownPayment: true,
      disbursedAmountPercentageForDownPayment: 20,
      enableAutoRepaymentForDownPayment: true,
      chargeOffBehaviour: 'REGULAR',
      enableInstallmentLevelDelinquency: false,
      dueDaysForRepaymentEvent: 1,
      overDueDaysForRepaymentEvent: 1,
      enableIncomeCapitalization: false,
      enableBuyDownFee: false,
      accountingRule: 2,
      principalVariationsForBorrowerCycle: [],
      numberOfRepaymentVariationsForBorrowerCycle: [],
      interestRateVariationsForBorrowerCycle: [],
      charges: [],
      allowAttributeOverrides: {
        amortizationType: true,
        interestType: true,
        transactionProcessingStrategyCode: true,
        interestCalculationPeriodType: true,
        inArrearsTolerance: true,
        repaymentEvery: true,
        graceOnPrincipalAndInterestPayment: true,
        graceOnArrearsAgeing: true,
      },
    })
  })
})

describe('buildPayload for Two Wheeler Loan', () => {
  const twoWheeler = (changes: Partial<FormState> = {}): FormState => ({
    ...initialStateFor('twoWheeler'),
    name: 'Two Wheeler Loan',
    shortName: 'TWL',
    currencyCode: 'INR',
    ...changes,
  })

  it('sends the user’s down payment percentage', () => {
    const payload = buildPayload(
      twoWheeler({ disbursedAmountPercentageForDownPayment: 25 }),
      'twoWheeler'
    )

    expect(payload.disbursedAmountPercentageForDownPayment).toBe(25)
    expect(payload.enableAutoRepaymentForDownPayment).toBe(true)
  })

  it('keeps down payment on even if the form says off', () => {
    const payload = buildPayload(
      twoWheeler({ enableDownPayment: false }),
      'twoWheeler'
    )

    expect(payload.enableDownPayment).toBe(true)
    expect(payload.disbursedAmountPercentageForDownPayment).toBe(20)
  })

  it.each<[FormState['delinquencyBucketId'], number | null]>([
    [3, 3],
    ['', null],
    [null, null],
  ])('sends the bucket %j as %j', (bucket, sent) => {
    expect(
      buildPayload(twoWheeler({ delinquencyBucketId: bucket }), 'twoWheeler')
        .delinquencyBucketId
    ).toBe(sent)
  })

  it('sends none of the multi-disbursement fields, as for Personal', () => {
    const payload = buildPayload(twoWheeler(), 'twoWheeler')

    for (const field of [
      'multiDisburseLoan',
      'maxTrancheCount',
      'allowFullTermForTranche',
      'outstandingLoanBalance',
      'disallowExpectedDisbursements',
      'allowVariableInstallments',
    ]) {
      expect(payload, field).not.toHaveProperty(field)
    }
  })
})

describe('buildPayload for Auto and Consumer Durable, against the Angular web app', () => {
  it.each([
    ['Auto', 'the wizard defaults', 'auto', autoDefaults],
    ['Auto', 'a Cumulative schedule', 'auto', autoCumulative],
    ['Auto', 'down payment off', 'auto', autoDownPaymentOff],
    ['Auto', 'actual days with a custom strategy', 'auto', autoActualDays],
    ['Auto', 'Cumulative with actual days', 'auto', autoCumulativeActualDays],
    ['Auto', 'edited schedule choices', 'auto', autoEdited],
    [
      'Consumer Durable',
      'the wizard defaults',
      'consumerDurable',
      consumerDurableDefaults,
    ],
    [
      'Consumer Durable',
      'a Cumulative schedule',
      'consumerDurable',
      consumerDurableCumulative,
    ],
    [
      'Consumer Durable',
      'top-up on, down payment off, daily interest',
      'consumerDurable',
      consumerDurableEdited,
    ],
    [
      'Auto',
      'interest recalculation as it starts',
      'auto',
      autoRecalculationDefaults,
    ],
    [
      'Auto',
      'a monthly rest on day 15 and monthly compounding',
      'auto',
      autoRecalculationMonthlyOnDay,
    ],
    [
      'Consumer Durable',
      'interest recalculation on a Cumulative schedule',
      'consumerDurable',
      consumerDurableRecalculationCumulative,
    ],
  ] as const)(
    'matches Angular for %s with %s',
    (_name, _case, profile, golden) => {
      expect(
        buildPayload(golden.state as FormState, profile, template)
      ).toEqual(golden.payload)
    }
  )
})

describe('buildPayload for a template that chooses its schedule', () => {
  const auto = (changes: Partial<FormState> = {}): FormState => ({
    ...initialStateFor('auto'),
    name: 'Auto Loan',
    shortName: 'AL1',
    currencyCode: 'USD',
    principal: 500000,
    interestRatePerPeriod: 10,
    ...changes,
  })
  const cumulative = {
    loanScheduleType: 'Cumulative',
    transactionProcessingStrategyCode: 'mifos-standard-strategy',
  }
  const refundTemplate = {
    supportedInterestRefundTypes: ['MERCHANT_ISSUED_REFUND'],
  }

  it('sends the chosen schedule and strategy, not a forced pair', () => {
    const payload = buildPayload(auto(cumulative), 'auto')

    expect(payload.loanScheduleType).toBe('CUMULATIVE')
    expect(payload.transactionProcessingStrategyCode).toBe(
      'mifos-standard-strategy'
    )
  })

  it('sends refund types and the charge-off behaviour only with Progressive', () => {
    const progressive = buildPayload(auto(), 'auto', refundTemplate)
    const notProgressive = buildPayload(
      auto(cumulative),
      'auto',
      refundTemplate
    )

    expect(progressive.supportedInterestRefundTypes).toEqual([
      'MERCHANT_ISSUED_REFUND',
    ])
    expect(progressive.chargeOffBehaviour).toBe('REGULAR')
    expect(notProgressive).not.toHaveProperty('supportedInterestRefundTypes')
    expect(notProgressive).not.toHaveProperty('chargeOffBehaviour')
  })

  it('sends the custom days in year strategy only with the advanced strategy and actual days', () => {
    const custom = {
      daysInYearType: 1,
      daysInYearCustomStrategy: 'FEB_29_PERIOD_ONLY',
    }

    expect(buildPayload(auto(custom), 'auto').daysInYearCustomStrategy).toBe(
      'FEB_29_PERIOD_ONLY'
    )
    expect(
      buildPayload(auto({ ...custom, ...cumulative }), 'auto')
    ).not.toHaveProperty('daysInYearCustomStrategy')
    expect(
      buildPayload(
        auto({ daysInYearCustomStrategy: 'FEB_29_PERIOD_ONLY' }),
        'auto'
      )
    ).not.toHaveProperty('daysInYearCustomStrategy')
  })

  it('leaves a cleared last installment threshold to Fineract, but sends 0', () => {
    expect(
      buildPayload(auto({ principalThresholdForLastInstallment: '' }), 'auto')
    ).not.toHaveProperty('principalThresholdForLastInstallment')
    expect(
      buildPayload(auto({ principalThresholdForLastInstallment: 0 }), 'auto')
        .principalThresholdForLastInstallment
    ).toBe(0)
  })

  it('drops the down payment details while down payment is off', () => {
    const payload = buildPayload(auto({ enableDownPayment: false }), 'auto')

    expect(payload.enableDownPayment).toBe(false)
    expect(payload).not.toHaveProperty(
      'disbursedAmountPercentageForDownPayment'
    )
    expect(payload).not.toHaveProperty('enableAutoRepaymentForDownPayment')
  })
})

describe('buildPayload with interest recalculation', () => {
  const recalculating = (changes: Partial<FormState> = {}): FormState => ({
    ...(autoRecalculationDefaults.state as FormState),
    ...changes,
  })

  it('sends none of the family while recalculation is off, whatever it holds', () => {
    const payload = buildPayload(
      recalculating({
        isInterestRecalculationEnabled: false,
        isArrearsBasedOnOriginalSchedule: true,
        disallowInterestCalculationOnPastDue: true,
      }),
      'auto'
    )

    expect(payload.isInterestRecalculationEnabled).toBe(false)
    for (const field of INTEREST_RECALCULATION_FIELDS) {
      expect(payload).not.toHaveProperty(field)
    }
  })

  // Angular sends these; Fineract reads them only for the frequency chosen
  it('drops a value left behind by another frequency', () => {
    const payload = buildPayload(
      recalculating({
        recalculationRestFrequencyType: 4,
        recalculationRestFrequencyInterval: 1,
        recalculationRestFrequencyNthDayType: -2,
        recalculationRestFrequencyOnDayType: 10,
        recalculationRestFrequencyDayOfWeekType: 7,
        recalculationCompoundingFrequencyType: 4,
      }),
      'auto'
    )

    expect(payload.recalculationRestFrequencyNthDayType).toBe(-2)
    expect(payload.recalculationRestFrequencyOnDayType).toBe(10)
    expect(payload).not.toHaveProperty(
      'recalculationRestFrequencyDayOfWeekType'
    )
    // Compounding is off (0), so its frequency is hidden too
    expect(payload).not.toHaveProperty('recalculationCompoundingFrequencyType')
  })

  it('drops a blank interval', () => {
    const payload = buildPayload(
      recalculating({
        recalculationRestFrequencyType: 3,
        recalculationRestFrequencyInterval: '',
        recalculationRestFrequencyDayOfWeekType: 1,
      }),
      'auto'
    )

    expect(payload).not.toHaveProperty('recalculationRestFrequencyInterval')
    expect(payload.recalculationRestFrequencyDayOfWeekType).toBe(1)
  })

  it('sends the past due rule for Progressive only', () => {
    const disallow = { disallowInterestCalculationOnPastDue: true }

    expect(
      buildPayload(recalculating(disallow), 'auto')
        .disallowInterestCalculationOnPastDue
    ).toBe(true)
    expect(
      buildPayload(
        recalculating({
          ...disallow,
          loanScheduleType: 'Cumulative',
          transactionProcessingStrategyCode: 'mifos-standard-strategy',
          rescheduleStrategyMethod: 3,
        }),
        'auto'
      )
    ).not.toHaveProperty('disallowInterestCalculationOnPastDue')
  })
})

describe('buildPayload for Education and Agriculture, against the Angular web app', () => {
  it.each([
    ['Education', 'the wizard defaults', 'education', educationDefaults],
    [
      'Education',
      '3 tranches and a shorter moratorium',
      'education',
      educationEdited,
    ],
    ['Agriculture', 'the wizard defaults', 'agriculture', agricultureDefaults],
    [
      'Agriculture',
      'two 6-month repayments and a longer NPA period',
      'agriculture',
      agricultureEdited,
    ],
  ] as const)(
    'matches Angular for %s with %s',
    (_name, _case, profile, golden) => {
      expect(
        buildPayload(golden.state as FormState, profile, template)
      ).toEqual(golden.payload)
    }
  )
})

describe('buildPayload for Gold and Loan vs Securities, against the Angular web app', () => {
  it.each([
    ['Gold', 'the wizard defaults', 'gold', goldDefaults],
    ['Gold', 'guarantee funds and an arrears tolerance', 'gold', goldGuarantee],
    ['Gold', 'guarantee funds and blank minimums', 'gold', goldBlankMinimums],
    [
      'Gold',
      'guarantee values left behind with the funds off',
      'gold',
      goldGuaranteeOff,
    ],
    [
      'Loan vs Securities',
      'the wizard defaults',
      'loanAgainstSecurities',
      securitiesDefaults,
    ],
    [
      'Loan vs Securities',
      'interest recalculation and guarantee funds',
      'loanAgainstSecurities',
      securitiesRecalculation,
    ],
  ] as const)(
    'matches Angular for %s with %s',
    (_name, _case, profile, golden) => {
      expect(
        buildPayload(golden.state as FormState, profile, template)
      ).toEqual(golden.payload)
    }
  )
})

describe('buildPayload rules for Gold and Loan vs Securities', () => {
  const form = (
    profile: 'gold' | 'loanAgainstSecurities',
    changes: Partial<FormState> = {}
  ) => ({
    ...initialStateFor(profile),
    name: 'Secured',
    shortName: 'SEC',
    currencyCode: 'USD',
    ...changes,
  })

  it.each(['gold', 'loanAgainstSecurities'] as const)(
    'leaves the multi-disburse fields out of the %s request',
    profile => {
      const payload = buildPayload(
        form(profile, { multiDisburseLoan: true, maxTrancheCount: 8 }),
        profile
      )
      for (const field of [
        'multiDisburseLoan',
        'maxTrancheCount',
        'allowFullTermForTranche',
        'disallowExpectedDisbursements',
        'outstandingLoanBalance',
      ]) {
        expect(payload, field).not.toHaveProperty(field)
      }
    }
  )

  it('keeps interest recalculation off for Gold whatever the form holds', () => {
    const payload = buildPayload(
      form('gold', { isInterestRecalculationEnabled: true }),
      'gold'
    )
    expect(payload.isInterestRecalculationEnabled).toBe(false)
    expect(payload).not.toHaveProperty('recalculationRestFrequencyType')
  })

  it('keeps the arrears tolerance of Loan vs Securities at its fixed value', () => {
    expect(
      buildPayload(
        form('loanAgainstSecurities', { inArrearsTolerance: 7 }),
        'loanAgainstSecurities'
      ).inArrearsTolerance
    ).toBe(50)
  })

  it.each(['gold', 'loanAgainstSecurities'] as const)(
    'sends no guarantee amounts for %s while funds are not held',
    profile => {
      const payload = buildPayload(
        form(profile, {
          holdGuaranteeFunds: false,
          mandatoryGuarantee: 100,
          minimumGuaranteeFromOwnFunds: 10,
        }),
        profile
      )
      expect(payload.holdGuaranteeFunds).toBe(false)
      for (const field of GUARANTEE_FUNDS_FIELDS) {
        expect(payload, field).not.toHaveProperty(field)
      }
    }
  )

  it('sends a 0 minimum, which is a value, and drops a blank one', () => {
    const payload = buildPayload(
      form('gold', {
        holdGuaranteeFunds: true,
        mandatoryGuarantee: 100,
        minimumGuaranteeFromOwnFunds: 0,
        minimumGuaranteeFromGuarantor: '',
      }),
      'gold'
    )
    expect(payload).toMatchObject({
      mandatoryGuarantee: 100,
      minimumGuaranteeFromOwnFunds: 0,
    })
    expect(payload).not.toHaveProperty('minimumGuaranteeFromGuarantor')
  })
})

describe('buildPayload for a template on the pinned Cumulative schedule', () => {
  const form = (profile: 'education' | 'agriculture') => ({
    ...initialStateFor(profile),
    name: 'Pinned',
    shortName: 'PIN',
    currencyCode: 'USD',
  })
  const MULTI_DISBURSE = {
    multiDisburseLoan: true,
    maxTrancheCount: 8,
    allowFullTermForTranche: false,
    disallowExpectedDisbursements: true,
  }

  it('sends the multi-disburse fields for Education only', () => {
    expect(buildPayload(form('education'), 'education')).toMatchObject(
      MULTI_DISBURSE
    )

    const agriculture = buildPayload(form('agriculture'), 'agriculture')
    for (const field of Object.keys(MULTI_DISBURSE)) {
      expect(agriculture, field).not.toHaveProperty(field)
    }
  })

  it.each(['education', 'agriculture'] as const)(
    'never sends a balance cap or variable installments for %s',
    profile => {
      const payload = buildPayload(form(profile), profile)

      expect(payload).not.toHaveProperty('outstandingLoanBalance')
      expect(payload).not.toHaveProperty('allowVariableInstallments')
    }
  )

  it.each([
    ['education', 'mifos-standard-strategy'],
    ['agriculture', 'principal-interest-penalties-fees-order-strategy'],
  ] as const)(
    'sends %s on the Cumulative schedule with %s, whatever the form holds',
    (profile, strategy) => {
      const payload = buildPayload(
        {
          ...form(profile),
          loanScheduleType: 'Progressive',
          transactionProcessingStrategyCode: ADVANCED,
        },
        profile
      )

      expect(payload).toMatchObject({
        loanScheduleType: 'CUMULATIVE',
        transactionProcessingStrategyCode: strategy,
      })
      expect(payload).not.toHaveProperty('chargeOffBehaviour')
    }
  )

  it('sends Agriculture’s days overdue before NPA from the form', () => {
    expect(
      buildPayload(
        { ...form('agriculture'), overdueDaysForNPA: 360 },
        'agriculture'
      ).overdueDaysForNPA
    ).toBe(360)
  })
})

describe('buildPayload for Home and Mortgage, against the Angular web app', () => {
  it.each([
    ['Home', 'the wizard defaults', 'home', homeDefaults],
    ['Home', 'edited tranche settings', 'home', homeTranches],
    ['Home', 'one disbursement', 'home', homeOneDisbursement],
    ['Home', 'a Cumulative schedule', 'home', homeCumulative],
    ['Mortgage', 'the wizard defaults', 'mortgage', mortgageDefaults],
    [
      'Mortgage',
      'interest recalculation and guarantee funds',
      'mortgage',
      mortgageRecalculation,
    ],
  ] as const)(
    'matches Angular for %s with %s',
    (_name, _case, profile, golden) => {
      expect(
        buildPayload(golden.state as FormState, profile, template)
      ).toEqual(golden.payload)
    }
  )

  // Angular sends the blank as an empty string
  it.each(['', null])('leaves a blank balance cap (%j) out', blank => {
    expect(
      buildPayload(
        { ...initialStateFor('home'), outstandingLoanBalance: blank },
        'home'
      )
    ).not.toHaveProperty('outstandingLoanBalance')
  })

  it('sends a balance cap of 0, which is a value', () => {
    expect(
      buildPayload(
        { ...initialStateFor('mortgage'), outstandingLoanBalance: 0 },
        'mortgage'
      ).outstandingLoanBalance
    ).toBe(0)
  })
})

// The variations are not among these: the loan cycle step adds them, held to
// Angular's in cycleModel.test.ts
describe('buildPayload for JLG, against the Angular web app', () => {
  it.each([
    ['the wizard defaults', jlgDefaults],
    ['terms that do not vary, on a loan that is not counted', jlgCycleOff],
    ['a weekly Cumulative schedule', jlgCumulative],
  ])('matches Angular for %s', (_case, golden) => {
    expect(buildPayload(golden.state as FormState, 'jlg', template)).toEqual(
      golden.payload
    )
  })
})
