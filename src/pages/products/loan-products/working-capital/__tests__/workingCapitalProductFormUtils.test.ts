/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import {
  buildPayload,
  clearedForClone,
  emptyForm,
  formFromProduct,
  missingAccounts,
  settingsErrors,
  termsErrors,
  toFineractDate,
  type WorkingCapitalFormState,
} from '../workingCapitalProductFormUtils'
import { addableTypes, allocationReducer } from '../workingCapitalAllocation'
import type {
  WorkingCapitalProduct,
  WorkingCapitalProductTemplate,
} from '../workingCapitalProductsApi'
import full from './fixtures/workingCapitalProductFull.json'
import accrual from './fixtures/workingCapitalProductAccrual.json'
import templateOptions from './fixtures/workingCapitalProductTemplateOptions.json'

const template = templateOptions as unknown as WorkingCapitalProductTemplate

const filled = (changes: Partial<WorkingCapitalFormState> = {}) => ({
  ...emptyForm(template),
  name: 'Merchant advance',
  shortName: 'MA',
  currencyCode: 'USD',
  digitsAfterDecimal: '2',
  principal: '5000',
  periodPaymentRate: '10',
  repaymentEvery: '1',
  repaymentFrequencyType: 'MONTHS',
  amortizationType: 'EIR',
  ...changes,
})

describe('toFineractDate', () => {
  it('formats yyyy-MM-dd the way the request carries it', () => {
    expect(toFineractDate('2026-12-05')).toBe('05 December 2026')
  })
})

describe('buildPayload', () => {
  it('sends only the TPV pricing group, without the form-only toggle', () => {
    const payload = buildPayload(
      filled({ annualEir: '12', paymentAmount: '3', minPeriodPaymentRate: '5' })
    )
    expect(payload).toMatchObject({
      paymentAmountCalculationStrategy: 'TPV',
      periodPaymentRate: 10,
      minPeriodPaymentRate: 5,
      locale: 'en',
      dateFormat: 'dd MMMM yyyy',
    })
    expect(payload).not.toHaveProperty('annualEir')
    expect(payload).not.toHaveProperty('paymentAmount')
    expect(payload).not.toHaveProperty('allowAttributeConfiguration')
  })

  it('sends only the annual EIR group, accepting a decimal comma', () => {
    const payload = buildPayload(
      filled({
        strategy: 'ANNUAL_EIR',
        annualEir: '12,5',
        periodPaymentRate: '10',
        discount: '2',
      })
    )
    expect(payload).toMatchObject({ annualEir: 12.5, discount: 2 })
    expect(payload).not.toHaveProperty('periodPaymentRate')
  })

  it('sends only the payment amount group', () => {
    const payload = buildPayload(
      filled({
        strategy: 'PAYMENT_AMOUNT',
        paymentAmount: '300',
        minPaymentAmount: '100',
      })
    )
    expect(payload).toMatchObject({ paymentAmount: 300, minPaymentAmount: 100 })
    expect(payload).not.toHaveProperty('periodPaymentRate')
    expect(payload).not.toHaveProperty('annualEir')
  })

  it('nulls the bucket and breach settings without a bucket or breach', () => {
    const payload = buildPayload(
      filled({
        delinquencyGraceDays: '3',
        breachGraceDays: '4',
        nearBreachId: '1',
      })
    )
    expect(payload).toMatchObject({
      delinquencyBucketId: null,
      delinquencyGraceDays: null,
      delinquencyStartType: null,
      breachId: null,
      nearBreachId: null,
      breachGraceDays: null,
      breachStartType: null,
    })
  })

  it('keeps them with a bucket and a breach', () => {
    const payload = buildPayload(
      filled({
        delinquencyBucketId: '2',
        delinquencyGraceDays: '3',
        delinquencyStartType: 'DISBURSEMENT',
        breachId: '1',
        nearBreachId: '1',
        breachGraceDays: '4',
        breachStartType: 'LOAN_CREATION',
      })
    )
    expect(payload).toMatchObject({
      delinquencyBucketId: 2,
      delinquencyGraceDays: 3,
      delinquencyStartType: 'DISBURSEMENT',
      breachId: 1,
      nearBreachId: 1,
      breachGraceDays: 4,
      breachStartType: 'LOAN_CREATION',
    })
  })

  it('sends the allocation in order, from 1, without a future rule', () => {
    const payload = buildPayload(filled())
    expect(payload.paymentAllocation).toEqual([
      {
        transactionType: 'DEFAULT',
        paymentAllocationOrder: [
          { order: 1, paymentAllocationRule: 'DUE_PENALTY' },
          { order: 2, paymentAllocationRule: 'DUE_FEE' },
          { order: 3, paymentAllocationRule: 'DUE_PRINCIPAL' },
          { order: 4, paymentAllocationRule: 'IN_ADVANCE_PENALTY' },
          { order: 5, paymentAllocationRule: 'IN_ADVANCE_FEE' },
          { order: 6, paymentAllocationRule: 'IN_ADVANCE_PRINCIPAL' },
        ],
      },
    ])
  })

  it('sends no accounts with accounting off, and the chosen ones with it on', () => {
    expect(
      buildPayload(filled({ accounts: { writeOffAccountId: '3' } }))
    ).not.toHaveProperty('writeOffAccountId')
    const payload = buildPayload(
      filled({
        accountingRule: 'ACC_DEF_REV_AM',
        accounts: { writeOffAccountId: '3', goodwillCreditAccountId: '' },
        advancedAccounting: true,
        advancedTables: {
          paymentChannelToFundSourceMappings: [
            { value: '1', account: '4' },
            { value: '', account: '' },
          ],
          chargeOffReasonToExpenseAccountMappings: [],
          writeOffReasonsToExpenseMappings: [],
        },
      })
    )
    expect(payload).toMatchObject({
      accountingRule: 'ACC_DEF_REV_AM',
      writeOffAccountId: 3,
      paymentChannelToFundSourceMappings: [
        { paymentTypeId: 1, fundSourceAccountId: 4 },
      ],
    })
    expect(payload).not.toHaveProperty('goodwillCreditAccountId')
  })

  it('formats the dates', () => {
    expect(
      buildPayload(filled({ startDate: '2026-01-02', closeDate: '2027-03-04' }))
    ).toMatchObject({
      startDate: '02 January 2026',
      closeDate: '04 March 2027',
    })
  })
})

describe('buildPayload in edit mode', () => {
  const emptied = filled({
    accountingRule: 'ACC_DEF_REV_AM',
    accounts: { writeOffAccountId: '3', goodwillCreditAccountId: '' },
  })

  it('sends null for what the user emptied, so Fineract clears it', () => {
    expect(buildPayload(emptied, 'edit')).toMatchObject({
      externalId: null,
      description: null,
      fundId: null,
      startDate: null,
      closeDate: null,
      minPrincipal: null,
      maxPrincipal: null,
      minPeriodPaymentRate: null,
      maxPeriodPaymentRate: null,
      goodwillCreditAccountId: null,
      writeOffAccountId: 3,
    })
  })

  it('leaves them out when creating', () => {
    const payload = buildPayload(emptied)
    for (const key of [
      'externalId',
      'fundId',
      'startDate',
      'minPrincipal',
      'goodwillCreditAccountId',
    ])
      expect(payload).not.toHaveProperty(key)
  })
})

describe('termsErrors', () => {
  it('requires the principal, the TPV rate, the repayment and no more', () => {
    const errors = termsErrors(emptyForm(template))
    expect(errors).toMatchObject({
      principal: 'required',
      periodPaymentRate: 'required',
      repaymentEvery: 'required',
      repaymentFrequencyType: 'required',
    })
    expect(errors.discount).toBeUndefined()
    expect(errors).not.toHaveProperty('annualEir')
  })

  it('checks the default is within the bounds', () => {
    expect(termsErrors(filled({ minPrincipal: '6000' })).principal).toBe(
      'withinBounds'
    )
    expect(
      termsErrors(
        filled({ periodPaymentRate: '10', maxPeriodPaymentRate: '5' })
      ).periodPaymentRate
    ).toBe('withinBounds')
  })

  it('validates an annual EIR: above 0, six decimals, not too large', () => {
    const eir = (annualEir: string) =>
      termsErrors(filled({ strategy: 'ANNUAL_EIR', annualEir, discount: '1' }))
        .annualEir
    expect(eir('0')).toBe('greaterThanZero')
    expect(eir('1.1234567')).toBe('maxDecimals')
    expect(eir('99999999999999')).toBe('tooLarge')
    expect(eir('12.123456')).toBeUndefined()
    // A sign is reported as such, not as too many decimals
    expect(eir('-1')).toBe('greaterThanZero')
    expect(eir('-1.5')).toBe('greaterThanZero')
    // A number too long to hold is too large, not accepted
    expect(eir('1' + '0'.repeat(309))).toBe('tooLarge')
    expect(eir('abc')).toBe('notANumber')
  })

  it('requires a discount above 0 unless the strategy is TPV', () => {
    expect(
      termsErrors(filled({ strategy: 'PAYMENT_AMOUNT', paymentAmount: '5' }))
        .discount
    ).toBe('required')
    expect(
      termsErrors(
        filled({
          strategy: 'PAYMENT_AMOUNT',
          paymentAmount: '5',
          discount: '0',
        })
      ).discount
    ).toBe('greaterThanZero')
  })
})

describe('settingsErrors', () => {
  it('only checks grace days once a bucket or breach is chosen', () => {
    expect(
      settingsErrors(filled({ delinquencyGraceDays: '-1' }))
        .delinquencyGraceDays
    ).toBeUndefined()
    expect(
      settingsErrors(
        filled({ delinquencyBucketId: '2', delinquencyGraceDays: '-1' })
      ).delinquencyGraceDays
    ).toBe('min')
  })
})

describe('missingAccounts', () => {
  it('lists the required accounts only with accounting on', () => {
    expect(missingAccounts(filled())).toEqual([])
    const missing = missingAccounts(
      filled({ accountingRule: 'ACC_DEF_REV_AM' })
    )
    expect(missing).toContain('fundSourceAccountId')
    expect(missing).not.toContain('goodwillCreditAccountId')
  })
})

describe('formFromProduct', () => {
  it('fills the form from a full product and sends it back unchanged', () => {
    const form = formFromProduct(
      full as unknown as WorkingCapitalProduct,
      template
    )
    expect(form.name).toBe((full as { name: string }).name)
    expect(form.accountingRule).toBe('NONE')
    expect(form.allocations.length).toBeGreaterThan(0)
    const payload = buildPayload(form)
    expect(payload.paymentAmountCalculationStrategy).toBe(form.strategy)
  })

  it('reads the accounts of an accounting product and sends them back', () => {
    const form = formFromProduct(
      accrual as unknown as WorkingCapitalProduct,
      template
    )
    expect(form.accountingRule).toBe('ACC_DEF_REV_AM')
    expect(missingAccounts(form)).toEqual([])
    const payload = buildPayload(form)
    const mappings = (
      accrual as { accountingMappings: Record<string, { id: number }> }
    ).accountingMappings
    expect(payload.fundSourceAccountId).toBe(mappings.fundSourceAccount.id)
    expect(payload.writeOffAccountId).toBe(mappings.writeOffAccount.id)
  })

  it('reads the master toggle from the overrides', () => {
    const none = formFromProduct(
      {
        ...(accrual as unknown as WorkingCapitalProduct),
        allowAttributeOverrides: {},
      },
      template
    )
    expect(none.allowAttributeConfiguration).toBe(false)
    const some = formFromProduct(
      {
        ...(accrual as unknown as WorkingCapitalProduct),
        allowAttributeOverrides: { breach: true },
      },
      template
    )
    expect(some.allowAttributeConfiguration).toBe(true)
  })

  it('clears the identity for a clone', () => {
    const form = clearedForClone(
      formFromProduct(full as unknown as WorkingCapitalProduct, template)
    )
    expect([form.name, form.shortName, form.externalId]).toEqual(['', '', ''])
  })
})

describe('allocationReducer', () => {
  const start = [{ transactionType: 'DEFAULT', rules: ['A', 'B', 'C'] }]
  it('moves a rule', () => {
    expect(
      allocationReducer(start, {
        type: 'move',
        transactionType: 'DEFAULT',
        from: 0,
        to: 1,
      })[0].rules
    ).toEqual(['B', 'A', 'C'])
  })
  it('ignores a move off either end', () => {
    expect(
      allocationReducer(start, {
        type: 'move',
        transactionType: 'DEFAULT',
        from: 0,
        to: -1,
      })
    ).toEqual(start)
  })
  it('adds a type once and removes it, but never DEFAULT', () => {
    const added = allocationReducer(start, {
      type: 'add',
      transactionType: 'REPAYMENT',
      rules: ['A'],
    })
    expect(added).toHaveLength(2)
    expect(
      allocationReducer(added, {
        type: 'add',
        transactionType: 'REPAYMENT',
        rules: [],
      })
    ).toBe(added)
    expect(
      allocationReducer(added, { type: 'remove', transactionType: 'REPAYMENT' })
    ).toEqual(start)
    expect(
      allocationReducer(start, { type: 'remove', transactionType: 'DEFAULT' })
    ).toBe(start)
  })
  it('offers the types not added yet, without DEFAULT', () => {
    expect(
      addableTypes(
        [{ code: 'DEFAULT' }, { code: 'REPAYMENT' }, { code: 'PAYOUT_REFUND' }],
        [
          { transactionType: 'DEFAULT', rules: [] },
          { transactionType: 'REPAYMENT', rules: [] },
        ]
      )
    ).toEqual(['PAYOUT_REFUND'])
  })
})
