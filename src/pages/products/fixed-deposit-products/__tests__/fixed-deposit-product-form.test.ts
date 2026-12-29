/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import {
  ACCOUNTING_RULE_ACCRUAL_PERIODIC,
  buildFixedDepositProductRequest,
  buildFixedDepositProductUpdateRequest,
  createInitialForm,
  toFixedDepositProductForm,
  withAttachedCharges,
  type FixedDepositProductResponse,
} from '../create-fixed-deposit-product/fixed-deposit-product-form'

const months = { id: 2, code: 'periodFrequencyType.months', value: 'Months' }

// The shape GET /fixeddepositproducts/{id} returns
const product: FixedDepositProductResponse = {
  name: 'FD 12M',
  shortName: 'FD12',
  description: 'Twelve month deposit',
  currency: { code: 'USD', decimalPlaces: 2, inMultiplesOf: 1 },
  minDepositAmount: 500,
  depositAmount: 1000,
  maxDepositAmount: 5000,
  interestCompoundingPeriodType: { id: 1 },
  interestPostingPeriodType: { id: 4 },
  interestCalculationType: { id: 1 },
  interestCalculationDaysInYearType: { id: 365 },
  minDepositTerm: 1,
  minDepositTermType: months,
  maxDepositTerm: 24,
  maxDepositTermType: months,
  preClosurePenalApplicable: true,
  preClosurePenalInterest: 1.5,
  preClosurePenalInterestOnType: { id: 1 },
  withHoldTax: false,
  activeChart: {
    id: 7,
    name: 'Chart A',
    fromDate: [2026, 1, 5],
    isPrimaryGroupingByAmount: false,
    chartSlabs: [
      {
        id: 11,
        periodType: months,
        fromPeriod: 1,
        toPeriod: 12,
        annualInterestRate: 5,
        description: '1-12 months',
      },
      {
        id: 12,
        periodType: months,
        fromPeriod: 13,
        toPeriod: 24,
        annualInterestRate: 6,
        description: '13-24 months',
      },
    ],
  },
  charges: [{ id: 3 }, { id: 4 }],
  accountingRule: { id: ACCOUNTING_RULE_ACCRUAL_PERIODIC },
  accountingMappings: {
    savingsReferenceAccount: { id: 21 },
    savingsControlAccount: { id: 22 },
    feeReceivableAccount: { id: 23 },
    penaltyReceivableAccount: { id: 24 },
    interestPayableAccount: { id: 25 },
  },
}

describe('toFixedDepositProductForm', () => {
  it('fills the form from the product', () => {
    const form = toFixedDepositProductForm(product)

    expect(form).toMatchObject({
      name: 'FD 12M',
      currencyCode: 'USD',
      digitsAfterDecimal: 2,
      inMultiplesOf: 1,
      depositAmount: 1000,
      interestCalculationDaysInYearType: 365,
      minDepositTermTypeId: 2,
      maxDepositTermTypeId: 2,
      preClosurePenalApplicable: true,
      preClosurePenalInterestOnTypeId: 1,
      chargeIds: [3, 4],
      accountingRule: ACCOUNTING_RULE_ACCRUAL_PERIODIC,
    })
    expect(form.chart).toMatchObject({
      id: 7,
      name: 'Chart A',
      fromDate: '2026-01-05',
      endDate: '',
    })
    expect(form.chart.chartSlabs[0]).toEqual({
      id: 11,
      periodType: 2,
      fromPeriod: 1,
      toPeriod: 12,
      amountRangeFrom: undefined,
      amountRangeTo: undefined,
      annualInterestRate: 5,
      description: '1-12 months',
    })
  })

  it('maps GL accounts whose response names differ from the request fields', () => {
    expect(toFixedDepositProductForm(product).accounts).toEqual({
      savingsReferenceAccountId: 21,
      savingsControlAccountId: 22,
      feesReceivableAccountId: 23,
      penaltiesReceivableAccountId: 24,
      interestPayableAccountId: 25,
    })
  })

  it('uses the first chart when no chart is active', () => {
    const { activeChart, ...rest } = product
    const form = toFixedDepositProductForm({
      ...rest,
      interestRateCharts: [{ ...activeChart, id: 9 }],
    })

    expect(form.chart.id).toBe(9)
  })
})

describe('buildFixedDepositProductUpdateRequest', () => {
  it('keeps the chart and slab ids, deletes removed slabs and adds new ones last', () => {
    const form = toFixedDepositProductForm(product)
    form.chart.chartSlabs = [
      form.chart.chartSlabs[0],
      {
        periodType: 2,
        fromPeriod: 13,
        annualInterestRate: 7,
        description: 'New',
      },
    ]

    const [chart] = buildFixedDepositProductUpdateRequest(
      form,
      [11, 12],
      form.chargeIds
    ).charts

    expect(chart.id).toBe(7)
    // New slabs come after the ones with ids, which Fineract needs
    expect(chart.chartSlabs).toEqual([
      expect.objectContaining({ id: 11, annualInterestRate: 5 }),
      { id: 12, delete: true },
      expect.not.objectContaining({ id: expect.anything() }),
    ])
  })

  it('sends cleared fields of the existing chart and slabs as null', () => {
    const form = toFixedDepositProductForm(product)
    form.chart.endDate = ''
    form.chart.description = ''
    form.chart.chartSlabs[0] = {
      ...form.chart.chartSlabs[0],
      toPeriod: undefined,
      description: undefined,
    }

    const [chart] = buildFixedDepositProductUpdateRequest(
      form,
      [11],
      form.chargeIds
    ).charts

    // Fineract keeps a field the request leaves out, so null clears it
    expect(chart.endDate).toBeNull()
    expect(chart.description).toBeNull()
    expect(chart.chartSlabs[0]).toMatchObject({
      id: 11,
      toPeriod: null,
      description: null,
    })
  })

  it('sends cleared optional settings as null and a cleared multiple as 0', () => {
    const form = {
      ...toFixedDepositProductForm(product),
      inMultiplesOf: undefined,
      lockinPeriodFrequency: undefined,
      maxDepositTerm: undefined,
      inMultiplesOfDepositTerm: undefined,
    }

    const request = buildFixedDepositProductUpdateRequest(
      form,
      [11],
      form.chargeIds
    )

    // Fineract keeps a field the request leaves out, so these clear them
    expect(request).toMatchObject({
      inMultiplesOf: 0,
      lockinPeriodFrequency: null,
      maxDepositTerm: null,
      inMultiplesOfDepositTerm: null,
    })
  })

  it('leaves the charges out when the user did not change them', () => {
    const form = toFixedDepositProductForm(product)

    const request = buildFixedDepositProductUpdateRequest(
      form,
      [11],
      form.chargeIds
    )

    // Fineract hides inactive charges on read, so resending would detach them
    expect(request).not.toHaveProperty('charges')
  })

  it('sends the charges when the user changed them', () => {
    const form = toFixedDepositProductForm(product)
    const loaded = form.chargeIds
    form.chargeIds = [...loaded, 99]

    const request = buildFixedDepositProductUpdateRequest(form, [11], loaded)

    expect(request.charges).toEqual(form.chargeIds.map(id => ({ id })))
  })
})

describe('buildFixedDepositProductRequest', () => {
  it('sends no chart id for a new product', () => {
    const [chart] = buildFixedDepositProductRequest(createInitialForm()).charts

    expect(chart).not.toHaveProperty('id')
  })
})

describe('edit page details', () => {
  it('leaves the currency multiple empty when the product stores 0', () => {
    const form = toFixedDepositProductForm({
      ...product,
      currency: { code: 'USD', decimalPlaces: 2, inMultiplesOf: 0 },
    })

    expect(form.inMultiplesOf).toBeUndefined()
  })

  it('adds attached charges the template does not list to the charge options', () => {
    const template = {
      chargeOptions: [{ id: 3, name: 'Opening fee' }],
    }

    const result = withAttachedCharges(template, [
      { id: 3, name: 'Opening fee' },
      { id: 9, name: 'Early closure penalty' },
    ])

    expect(result.chargeOptions).toEqual([
      { id: 3, name: 'Opening fee' },
      { id: 9, name: 'Early closure penalty' },
    ])
  })

  it('keeps the template as it is when every attached charge is listed', () => {
    const template = { chargeOptions: [{ id: 3, name: 'Opening fee' }] }

    expect(withAttachedCharges(template, [{ id: 3 }])).toBe(template)
    expect(withAttachedCharges(template)).toBe(template)
  })
})
