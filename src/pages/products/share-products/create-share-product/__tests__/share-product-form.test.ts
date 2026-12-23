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
  buildShareProductPayload,
  buildShareProductUpdatePayload,
  toDateInput,
  toShareProductForm,
  type ShareProductResponse,
} from '../share-product-form'

// Shaped like GET /products/share/{id} from Fineract develop
const savedProduct: ShareProductResponse = {
  id: 1,
  name: 'Member Shares',
  shortName: 'MSH',
  description: 'Cooperative member shares',
  currency: { code: 'USD', decimalPlaces: 2, inMultiplesOf: 1 },
  totalShares: 10000,
  totalSharesIssued: 5000,
  unitPrice: 10,
  minimumShares: 1,
  nominalShares: 10,
  maximumShares: 100,
  marketPrice: [
    { id: 2, fromDate: [2027, 6, 1], shareValue: 12 },
    { id: 1, fromDate: [2027, 1, 1], shareValue: 11 },
  ],
  charges: [{ id: 1, name: 'Share activation fee' }],
  allowDividendCalculationForInactiveClients: true,
  lockinPeriod: 6,
  lockPeriodTypeEnum: { id: 2, value: 'Months' },
  minimumActivePeriod: 30,
  minimumActivePeriodForDividendsTypeEnum: { id: 0, value: 'Days' },
  accountingRule: { id: 2, value: 'CASH BASED' },
  accountingMappings: {
    shareReferenceId: { id: 1 },
    shareSuspenseId: { id: 2 },
    shareEquityId: { id: 3 },
    incomeFromFeeAccountId: { id: 4 },
  },
}

describe('toDateInput', () => {
  it('formats a Fineract date array for a date input', () => {
    expect(toDateInput([2027, 1, 5])).toBe('2027-01-05')
  })

  it('returns an empty string for a missing date', () => {
    expect(toDateInput(undefined)).toBe('')
  })
})

describe('toShareProductForm', () => {
  it('maps the response names to the request names', () => {
    const form = toShareProductForm(savedProduct)

    expect(form).toMatchObject({
      name: 'Member Shares',
      shortName: 'MSH',
      currencyCode: 'USD',
      digitsAfterDecimal: 2,
      inMultiplesOf: 1,
      totalShares: 10000,
      sharesIssued: 5000,
      unitPrice: 10,
      minimumShares: 1,
      nominalShares: 10,
      maximumShares: 100,
      minimumActivePeriodForDividends: 30,
      minimumactiveperiodFrequencyType: 0,
      lockinPeriodFrequency: 6,
      lockinPeriodFrequencyType: 2,
      allowDividendCalculationForInactiveClients: true,
      chargeIds: [1],
      accountingRule: ACCOUNTING_RULE.cash,
      glMappings: {
        shareReferenceId: 1,
        shareSuspenseId: 2,
        shareEquityId: 3,
        incomeFromFeeAccountId: 4,
      },
    })
  })

  it('keeps the market price ids and sorts the periods by date', () => {
    expect(toShareProductForm(savedProduct).marketPricePeriods).toEqual([
      { id: 1, fromDate: '2027-01-01', shareValue: 11 },
      { id: 2, fromDate: '2027-06-01', shareValue: 12 },
    ])
  })

  it('leaves out a period type Fineract stored as Invalid', () => {
    const form = toShareProductForm({
      ...savedProduct,
      lockinPeriod: undefined,
      lockPeriodTypeEnum: { id: 4, value: 'Invalid' },
    })

    expect(form.lockinPeriodFrequency).toBeUndefined()
    expect(form.lockinPeriodFrequencyType).toBeUndefined()
  })

  it('reads a stored 0 multiple as not set', () => {
    const form = toShareProductForm({
      ...savedProduct,
      currency: { code: 'USD', decimalPlaces: 2, inMultiplesOf: 0 },
    })

    expect(form.inMultiplesOf).toBeUndefined()
  })

  it('reads a stored 0 minimum as not set', () => {
    const form = toShareProductForm({ ...savedProduct, minimumShares: 0 })

    expect(form.minimumShares).toBeUndefined()
  })

  it('has no GL accounts for a product without accounting', () => {
    const form = toShareProductForm({
      ...savedProduct,
      accountingRule: { id: 1, value: 'NONE' },
      accountingMappings: undefined,
    })

    expect(form.accountingRule).toBe(ACCOUNTING_RULE.none)
    expect(form.glMappings).toEqual({})
  })
})

describe('buildShareProductUpdatePayload', () => {
  const saved = toShareProductForm(savedProduct)

  it('sends the saved product back as it was loaded', () => {
    expect(buildShareProductUpdatePayload(saved, saved)).toMatchObject({
      name: 'Member Shares',
      sharesIssued: 5000,
      shareCapital: 50000,
      lockinPeriodFrequency: 6,
      lockinPeriodFrequencyType: 2,
      minimumActivePeriodForDividends: 30,
      minimumactiveperiodFrequencyType: 0,
      accountingRule: ACCOUNTING_RULE.cash,
      shareEquityId: 3,
    })
  })

  it('keeps a stored 0 multiple and leaves a stored 0 minimum out', () => {
    const zeros = toShareProductForm({
      ...savedProduct,
      currency: { code: 'USD', decimalPlaces: 2, inMultiplesOf: 0 },
      minimumShares: 0,
    })
    const payload = JSON.parse(
      JSON.stringify(buildShareProductUpdatePayload(zeros, zeros))
    )

    // The multiple must be sent, or Fineract ignores the whole currency
    expect(payload.inMultiplesOf).toBe(0)
    // Fineract rejects an explicit 0 minimum; leaving it out keeps it
    expect(payload).not.toHaveProperty('minimumShares')
  })

  it('keeps the share capital of a product with no shares issued on an unrelated edit', () => {
    const noneIssued = toShareProductForm({
      ...savedProduct,
      totalSharesIssued: undefined,
    })
    const payload = buildShareProductUpdatePayload(
      { ...noneIssued, description: 'New description' },
      noneIssued
    )

    // With a unit price but no shares issued, Fineract would recompute the
    // capital from the total shares, so the unchanged unit price is left out
    expect(payload).not.toHaveProperty('unitPrice')
    expect(payload).toMatchObject({ description: 'New description' })
  })

  it('sends a changed unit price, and the unit price whenever shares are issued', () => {
    const noneIssued = toShareProductForm({
      ...savedProduct,
      totalSharesIssued: undefined,
    })

    expect(
      buildShareProductUpdatePayload(
        { ...noneIssued, unitPrice: 12 },
        noneIssued
      ).unitPrice
    ).toBe(12)
    expect(buildShareProductUpdatePayload(saved, saved).unitPrice).toBe(
      saved.unitPrice
    )
  })

  it('leaves the charges out when they did not change', () => {
    // Fineract hides deactivated charges but keeps them attached, so sending
    // the visible list back would detach them
    expect(buildShareProductUpdatePayload(saved, saved)).not.toHaveProperty(
      'chargesSelected'
    )
  })

  it('sends the charges when one is added or removed', () => {
    expect(
      buildShareProductUpdatePayload({ ...saved, chargeIds: [1, 5] }, saved)
        .chargesSelected
    ).toEqual([{ id: 1 }, { id: 5 }])
    expect(
      buildShareProductUpdatePayload({ ...saved, chargeIds: [] }, saved)
        .chargesSelected
    ).toEqual([])
  })

  it('sends existing market prices with their ids and new ones without', () => {
    const payload = buildShareProductUpdatePayload(
      {
        ...saved,
        marketPricePeriods: [
          saved.marketPricePeriods[1],
          { fromDate: '2027-12-01', shareValue: 14 },
        ],
      },
      saved
    )

    expect(payload.marketPricePeriods).toEqual([
      {
        id: 2,
        fromDate: '2027-06-01',
        shareValue: 12,
        dateFormat: 'yyyy-MM-dd',
        locale: 'en',
      },
      {
        fromDate: '2027-12-01',
        shareValue: 14,
        dateFormat: 'yyyy-MM-dd',
        locale: 'en',
      },
    ])
  })

  it('clears a removed lock-in period without sending its type', () => {
    const payload = buildShareProductUpdatePayload(
      {
        ...saved,
        lockinPeriodFrequency: undefined,
        lockinPeriodFrequencyType: undefined,
      },
      saved
    )

    expect(payload.lockinPeriodFrequency).toBeNull()
    expect(payload).not.toHaveProperty('lockinPeriodFrequencyType')
  })

  it('clears a removed minimum active period without sending its type', () => {
    const payload = buildShareProductUpdatePayload(
      { ...saved, minimumActivePeriodForDividends: undefined },
      saved
    )

    expect(payload.minimumActivePeriodForDividends).toBeNull()
    expect(payload).not.toHaveProperty('minimumactiveperiodFrequencyType')
  })

  it('sends no GL accounts when accounting is switched off', () => {
    const payload = buildShareProductUpdatePayload(
      { ...saved, accountingRule: ACCOUNTING_RULE.none },
      saved
    )

    expect(payload.accountingRule).toBe(ACCOUNTING_RULE.none)
    expect(payload).not.toHaveProperty('shareEquityId')
  })
})

describe('buildShareProductPayload', () => {
  it('sends new market prices without an id', () => {
    const payload = buildShareProductPayload({
      ...toShareProductForm(savedProduct),
      marketPricePeriods: [{ fromDate: '2027-01-01', shareValue: 11 }],
    })

    expect(payload.marketPricePeriods).toEqual([
      {
        fromDate: '2027-01-01',
        shareValue: 11,
        dateFormat: 'yyyy-MM-dd',
        locale: 'en',
      },
    ])
  })
})
