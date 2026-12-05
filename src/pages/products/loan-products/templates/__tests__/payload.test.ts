/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import { ADVANCED_PAYMENT_ALLOCATION_STRATEGY as ADVANCED } from '../../loanScheduleRules'
import { INITIAL_FORM_STATE, type FormState } from '../config/formState'
import { buildPayload } from '../config/payload'
import { initialStateFor } from '../config/profiles'
// The default fields of a real Fineract loan product template
import template from './fixtures/loanProductTemplateDefaults.json'
// What the Angular web app's buildPayload returns for each `state`. The states
// leave out Angular's UI-only charge helpers (chargeName, overdueCharge), which
// React does not have and Angular deletes before sending.
import wizardDefaults from './fixtures/personal-wizard-defaults.json'
import semiMonthly from './fixtures/personal-semi-monthly.json'
import edgeValues from './fixtures/personal-edge-values.json'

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

  it('sends the template’s interest refund types as codes', () => {
    const payload = buildPayload(personal(), 'personal', {
      ...ANGULAR_SPEC_TEMPLATE,
      supportedInterestRefundTypes: [
        { id: 'MERCHANT_ISSUED_REFUND', value: 'Merchant issued refund' },
        'PAYOUT_REFUND',
      ],
    })

    expect(payload.supportedInterestRefundTypes).toEqual([
      'MERCHANT_ISSUED_REFUND',
      'PAYOUT_REFUND',
    ])
    expect(payload.chargeOffBehaviour).toBe('REGULAR')
  })

  it('sends no interest refund types when the template has none', () => {
    const payload = buildPayload(personal(), 'personal', {
      ...ANGULAR_SPEC_TEMPLATE,
      supportedInterestRefundTypes: [],
    })

    expect(payload).not.toHaveProperty('supportedInterestRefundTypes')
  })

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
