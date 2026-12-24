/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import {
  ACCOUNTING_RULE,
  buildRecurringDepositProductPayload,
  buildRecurringDepositProductUpdatePayload,
  getSlabRangeError,
  initialRecurringDepositProductForm,
  toRecurringDepositProductForm,
  type ChartSlabForm,
  type RecurringDepositProductResponse,
  type RecurringDepositProductTemplate,
  withAttachedCharges,
} from '../recurring-deposit-product-form'

const slab = (fields: Partial<ChartSlabForm>): ChartSlabForm => ({
  periodType: 2,
  annualInterestRate: 5,
  description: '',
  ...fields,
})

describe('getSlabRangeError', () => {
  it('accepts periods that follow on from each other', () => {
    const slabs = [
      slab({ fromPeriod: 1, toPeriod: 6 }),
      slab({ fromPeriod: 7, toPeriod: 12 }),
      slab({ fromPeriod: 13 }),
    ]
    expect(getSlabRangeError(slabs, false)).toBeNull()
  })

  it('finds a gap between periods', () => {
    const slabs = [
      slab({ fromPeriod: 1, toPeriod: 6 }),
      slab({ fromPeriod: 8, toPeriod: 12 }),
    ]
    expect(getSlabRangeError(slabs, false)).toBe('gap')
  })

  it('finds overlapping periods, whatever order they are entered in', () => {
    const slabs = [
      slab({ fromPeriod: 6, toPeriod: 12 }),
      slab({ fromPeriod: 1, toPeriod: 6 }),
    ]
    expect(getSlabRangeError(slabs, false)).toBe('overlap')
  })

  it('treats a slab with no end as covering everything after it', () => {
    const slabs = [slab({ fromPeriod: 1 }), slab({ fromPeriod: 7 })]
    expect(getSlabRangeError(slabs, false)).toBe('overlap')
  })

  it('needs the same period type on every slab', () => {
    const slabs = [
      slab({ fromPeriod: 1, toPeriod: 6 }),
      slab({ periodType: 1, fromPeriod: 7 }),
    ]
    expect(getSlabRangeError(slabs, false)).toBe('periodTypeMismatch')
  })

  it('checks the amount ranges inside each period group', () => {
    const valid = [
      slab({
        fromPeriod: 1,
        toPeriod: 6,
        amountRangeFrom: 1,
        amountRangeTo: 100,
      }),
      slab({ fromPeriod: 1, toPeriod: 6, amountRangeFrom: 101 }),
    ]
    expect(getSlabRangeError(valid, false)).toBeNull()
    const gap = [
      slab({
        fromPeriod: 1,
        toPeriod: 6,
        amountRangeFrom: 1,
        amountRangeTo: 100,
      }),
      slab({ fromPeriod: 1, toPeriod: 6, amountRangeFrom: 150 }),
    ]
    expect(getSlabRangeError(gap, false)).toBe('gap')
  })

  it('finds an overlap when one slab in a group has no amount range', () => {
    const slabs = [
      slab({ fromPeriod: 1, toPeriod: 6 }),
      slab({ fromPeriod: 1, toPeriod: 6, amountRangeFrom: 1 }),
    ]
    expect(getSlabRangeError(slabs, false)).toBe('overlap')
  })

  it('groups by amount first when the chart says so', () => {
    const slabs = [
      slab({ periodType: undefined, amountRangeFrom: 1, amountRangeTo: 1000 }),
      slab({ periodType: undefined, amountRangeFrom: 1001 }),
    ]
    expect(getSlabRangeError(slabs, true)).toBeNull()
    expect(
      getSlabRangeError(
        [slabs[0], { ...slabs[1], amountRangeFrom: 1002 }],
        true
      )
    ).toBe('gap')
  })

  it('compares decimal amounts exactly', () => {
    const slabs = [
      slab({ fromPeriod: 1, amountRangeFrom: 1, amountRangeTo: 1000.33 }),
      slab({ fromPeriod: 1, amountRangeFrom: 1001.33 }),
    ]
    expect(getSlabRangeError(slabs, false)).toBeNull()
    expect(
      getSlabRangeError(
        [slabs[0], { ...slabs[1], amountRangeFrom: 1000.34 }],
        false
      )
    ).toBe('gap')
  })

  it('needs the chart to start from 0 or 1', () => {
    expect(getSlabRangeError([slab({ fromPeriod: 0 })], false)).toBeNull()
    expect(getSlabRangeError([slab({ fromPeriod: 6 })], false)).toBe('start')
    const byAmount = [
      slab({ periodType: undefined, amountRangeFrom: 0, amountRangeTo: 999 }),
      slab({ periodType: undefined, amountRangeFrom: 1000 }),
    ]
    expect(getSlabRangeError(byAmount, true)).toBeNull()
    expect(
      getSlabRangeError(
        [slab({ periodType: undefined, amountRangeFrom: 500 })],
        true
      )
    ).toBe('start')
  })

  it('needs the ranges inside each group to start from 0 or 1', () => {
    const valid = [
      slab({ fromPeriod: 1, toPeriod: 6, amountRangeFrom: 0 }),
      slab({ fromPeriod: 7, amountRangeFrom: 1 }),
    ]
    expect(getSlabRangeError(valid, false)).toBeNull()
    const secondGroup = [
      slab({ fromPeriod: 1, toPeriod: 6, amountRangeFrom: 1 }),
      slab({ fromPeriod: 7, amountRangeFrom: 100 }),
    ]
    expect(getSlabRangeError(secondGroup, false)).toBe('secondaryStart')
    const byAmount = [
      slab({ amountRangeFrom: 1, amountRangeTo: 1000, fromPeriod: 3 }),
      slab({ amountRangeFrom: 1001, fromPeriod: 1 }),
    ]
    expect(getSlabRangeError(byAmount, true)).toBe('secondaryStart')
  })

  it('ignores a period type on a slab with no from period', () => {
    const slabs = [
      slab({ periodType: 1, amountRangeFrom: 1, amountRangeTo: 1000 }),
      slab({ periodType: 2, amountRangeFrom: 1001 }),
    ]
    expect(getSlabRangeError(slabs, true)).toBeNull()
  })
})

describe('buildRecurringDepositProductPayload', () => {
  it('leaves out a period type that has no value', () => {
    const payload = buildRecurringDepositProductPayload({
      ...initialRecurringDepositProductForm,
      minDepositTerm: 6,
      minDepositTermTypeId: 2,
      lockinPeriodFrequencyType: 2,
      inMultiplesOfDepositTermTypeId: 2,
      maxDepositTermTypeId: 2,
      chart: {
        ...initialRecurringDepositProductForm.chart,
        isPrimaryGroupingByAmount: true,
        chartSlabs: [
          { periodType: 2, amountRangeFrom: 1, description: '' },
          { periodType: 2, fromPeriod: 1, amountRangeFrom: 1, description: '' },
        ],
      },
    })
    expect(payload.minDepositTermTypeId).toBe(2)
    expect(payload.lockinPeriodFrequencyType).toBeUndefined()
    expect(payload.inMultiplesOfDepositTermTypeId).toBeUndefined()
    expect(payload.maxDepositTermTypeId).toBeUndefined()
    const [first, second] = payload.charts[0].chartSlabs
    expect(first.periodType).toBeUndefined()
    expect(second.periodType).toBe(2)
  })
})

const months = { id: 2, code: 'periodFrequencyType.months', value: 'Months' }

// The shape GET /recurringdepositproducts/{id} returns
const product: RecurringDepositProductResponse = {
  name: 'RD 12M',
  shortName: 'RD12',
  description: 'Twelve month recurring deposit',
  currency: { code: 'USD', decimalPlaces: 2, inMultiplesOf: 1 },
  depositAmount: 1000,
  interestCompoundingPeriodType: { id: 1 },
  interestPostingPeriodType: { id: 4 },
  interestCalculationType: { id: 1 },
  interestCalculationDaysInYearType: { id: 365 },
  isMandatoryDeposit: true,
  adjustAdvanceTowardsFuturePayments: true,
  lockinPeriodFrequency: 2,
  lockinPeriodFrequencyType: months,
  minDepositTerm: 1,
  minDepositTermType: months,
  preClosurePenalApplicable: true,
  preClosurePenalInterest: 1.5,
  preClosurePenalInterestOnType: { id: 1 },
  minBalanceForInterestCalculation: 100,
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
        annualInterestRate: 6,
      },
    ],
  },
  charges: [{ id: 3 }],
  accountingRule: { id: ACCOUNTING_RULE.accrualPeriodic },
  accountingMappings: {
    savingsReferenceAccount: { id: 21 },
    feeReceivableAccount: { id: 23 },
    penaltyReceivableAccount: { id: 24 },
  },
}

describe('toRecurringDepositProductForm', () => {
  it('fills the form from the product', () => {
    const form = toRecurringDepositProductForm(product)

    expect(form).toMatchObject({
      name: 'RD 12M',
      currencyCode: 'USD',
      inMultiplesOf: 1,
      depositAmount: 1000,
      isMandatoryDeposit: true,
      adjustAdvanceTowardsFuturePayments: true,
      allowWithdrawal: false,
      lockinPeriodFrequencyType: 2,
      minDepositTermTypeId: 2,
      preClosurePenalInterestOnTypeId: 1,
      minBalanceForInterestCalculation: 100,
      chargeIds: [3],
      accountingRule: ACCOUNTING_RULE.accrualPeriodic,
    })
    expect(form.chart).toMatchObject({
      id: 7,
      name: 'Chart A',
      fromDate: '2026-01-05',
      endDate: '',
    })
    expect(form.chart.chartSlabs[1]).toMatchObject({
      id: 12,
      periodType: 2,
      fromPeriod: 13,
      description: '',
    })
  })

  it('maps GL accounts whose response names differ from the request fields', () => {
    expect(toRecurringDepositProductForm(product).glMappings).toEqual({
      savingsReferenceAccountId: 21,
      feesReceivableAccountId: 23,
      penaltiesReceivableAccountId: 24,
    })
  })

  it('uses the first chart when no chart is active', () => {
    const { activeChart, ...rest } = product
    const form = toRecurringDepositProductForm({
      ...rest,
      interestRateCharts: [{ ...activeChart, id: 9 }],
    })

    expect(form.chart.id).toBe(9)
  })
})

describe('buildRecurringDepositProductUpdatePayload', () => {
  it('keeps the chart and slab ids, deletes removed slabs and adds new ones last', () => {
    const form = toRecurringDepositProductForm(product)
    form.chart.chartSlabs = [
      slab({ fromPeriod: 13, annualInterestRate: 7, description: 'New' }),
      form.chart.chartSlabs[0],
    ]

    const [chart] = buildRecurringDepositProductUpdatePayload(
      form,
      [11, 12],
      form.chargeIds
    ).charts

    expect(chart.id).toBe(7)
    // New slabs come after the ones with ids, which Fineract needs
    expect(chart.chartSlabs).toEqual([
      expect.objectContaining({ id: 11, annualInterestRate: 5 }),
      { id: 12, delete: true },
      expect.objectContaining({ fromPeriod: 13, annualInterestRate: 7 }),
    ])
    expect(chart.chartSlabs[2]).not.toHaveProperty('id', expect.anything())
  })

  it('sends no chart id for a new product', () => {
    const [chart] = buildRecurringDepositProductPayload(
      initialRecurringDepositProductForm
    ).charts

    expect(chart.id).toBeUndefined()
  })

  it('sends null for cleared fields of an existing chart and slab, so Fineract clears them', () => {
    const form = toRecurringDepositProductForm(product)
    form.chart.description = ''
    form.chart.endDate = ''
    form.chart.chartSlabs = [
      { ...form.chart.chartSlabs[0], toPeriod: undefined, description: '' },
      slab({ fromPeriod: 13 }),
    ]

    const [chart] = buildRecurringDepositProductUpdatePayload(
      form,
      [11],
      form.chargeIds
    ).charts

    expect(chart.description).toBeNull()
    expect(chart.endDate).toBeNull()
    expect(chart.chartSlabs[0]).toMatchObject({
      id: 11,
      toPeriod: null,
      description: null,
    })
    // A new slab has nothing to clear, so its empty fields stay out
    expect(chart.chartSlabs[1]).not.toHaveProperty('toPeriod', null)
    expect(chart.chartSlabs[1]).toHaveProperty('description', undefined)
  })
})

describe('clearing optional settings on edit', () => {
  it('sends null so Fineract clears them, and leaves the deposit amount limits alone', () => {
    const form = {
      ...toRecurringDepositProductForm(product),
      lockinPeriodFrequency: undefined,
      maxDepositTerm: undefined,
      inMultiplesOfDepositTerm: undefined,
      minBalanceForInterestCalculation: undefined,
      minDepositAmount: undefined,
    }

    const payload = buildRecurringDepositProductUpdatePayload(
      form,
      [],
      form.chargeIds
    )

    expect(payload).toMatchObject({
      lockinPeriodFrequency: null,
      maxDepositTerm: null,
      inMultiplesOfDepositTerm: null,
      minBalanceForInterestCalculation: null,
    })
    // Fineract rejects null for these, so they stay out of the request
    expect(payload.minDepositAmount).toBeUndefined()
    expect(payload.maxDepositTermTypeId).toBeUndefined()
  })
})

describe('editing the currency multiple', () => {
  it('reads a stored 0 as no multiple', () => {
    const form = toRecurringDepositProductForm({
      ...product,
      currency: { code: 'USD', decimalPlaces: 2, inMultiplesOf: 0 },
    })

    expect(form.inMultiplesOf).toBeUndefined()
  })

  it('sends 0 when the multiple is cleared, so Fineract resets it', () => {
    const form = {
      ...toRecurringDepositProductForm(product),
      inMultiplesOf: undefined,
    }

    expect(
      buildRecurringDepositProductUpdatePayload(form, [], form.chargeIds)
        .inMultiplesOf
    ).toBe(0)
  })
})

describe('editing the charges', () => {
  it('leaves the charges out when the user did not change them', () => {
    const form = toRecurringDepositProductForm(product)

    const payload = buildRecurringDepositProductUpdatePayload(
      form,
      [],
      form.chargeIds
    )

    // Fineract hides inactive charges on read, so resending would detach them
    expect(payload).not.toHaveProperty('charges')
  })

  it('sends the charges when the user changed them', () => {
    const form = toRecurringDepositProductForm(product)
    const loaded = form.chargeIds
    form.chargeIds = [...loaded, 99]

    const payload = buildRecurringDepositProductUpdatePayload(form, [], loaded)

    expect(payload.charges).toEqual(form.chargeIds.map(id => ({ id })))
  })
})

describe('withAttachedCharges', () => {
  const template: RecurringDepositProductTemplate = {
    chargeOptions: [{ id: 3, name: 'Withdrawal fee' }],
  }

  it('adds attached charges the template does not list, such as penalties', () => {
    const result = withAttachedCharges(template, [
      { id: 3, name: 'Withdrawal fee' },
      { id: 8, name: 'Penalty' },
    ])

    expect(result.chargeOptions?.map(charge => charge.id)).toEqual([3, 8])
  })

  it('returns the template unchanged when every charge is listed', () => {
    expect(withAttachedCharges(template, [{ id: 3 }])).toBe(template)
  })
})
