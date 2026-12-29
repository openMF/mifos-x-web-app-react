/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import {
  accountingRuleChangeNeedsMappings,
  toSavingsProductForm,
  toSavingsProductRequest,
  toSavingsProductUpdateRequest,
  validateSavingsProductCurrency,
  validateSavingsProductTerms,
} from '../savings-product-payload'

describe('toSavingsProductRequest', () => {
  it('sends the added charges as an array', () => {
    const body = JSON.parse(
      JSON.stringify(
        toSavingsProductRequest({
          name: 'Basic savings',
          charges: new Set([{ id: 3 }, { id: 5 }]),
        })
      )
    )

    expect(body.charges).toEqual([{ id: 3 }, { id: 5 }])
    expect(body.name).toBe('Basic savings')
  })

  it('leaves charges out when none were added', () => {
    const body = JSON.parse(
      JSON.stringify(toSavingsProductRequest({ name: 'Basic savings' }))
    )

    expect(body).not.toHaveProperty('charges')
  })
})

describe('toSavingsProductForm', () => {
  // The shape GET /savingsproducts/{id} returns: enums and the accounting rule as
  // objects, the currency nested, and charges as charge objects.
  const product = {
    id: 4,
    name: 'Basic savings',
    shortName: 'BS',
    description: 'Everyday account',
    currency: { code: 'USD', decimalPlaces: 2, inMultiplesOf: 5 },
    nominalAnnualInterestRate: 3.5,
    interestCompoundingPeriodType: { id: 1, code: 'c', value: 'Daily' },
    interestPostingPeriodType: { id: 4, code: 'p', value: 'Monthly' },
    interestCalculationType: { id: 1, code: 't', value: 'Daily Balance' },
    interestCalculationDaysInYearType: { id: 365, code: 'd', value: '365' },
    accountingRule: { id: 2, code: 'r', value: 'CASH BASED' },
    charges: [
      { id: 3, name: 'Monthly fee' },
      { id: 5, name: 'Withdrawal fee' },
    ],
    minRequiredOpeningBalance: 100,
  } as unknown as Parameters<typeof toSavingsProductForm>[0]

  it('fills the form fields from the product', () => {
    const form = toSavingsProductForm(product)

    expect(form).toMatchObject({
      locale: 'en',
      name: 'Basic savings',
      shortName: 'BS',
      description: 'Everyday account',
      currencyCode: 'USD',
      digitsAfterDecimal: 2,
      inMultiplesOf: 5,
      nominalAnnualInterestRate: 3.5,
      interestCompoundingPeriodType: 1,
      interestPostingPeriodType: 4,
      interestCalculationType: 1,
      interestCalculationDaysInYearType: 365,
      accountingRule: 2,
    })
  })

  it('sends the existing charges back by id', () => {
    const body = JSON.parse(
      JSON.stringify(toSavingsProductRequest(toSavingsProductForm(product)))
    )

    expect(body.charges).toEqual([{ id: 3 }, { id: 5 }])
  })

  it('leaves out the fields the form does not edit, so the update keeps them', () => {
    const body = JSON.parse(
      JSON.stringify(toSavingsProductRequest(toSavingsProductForm(product)))
    )

    expect(body).not.toHaveProperty('id')
    expect(body).not.toHaveProperty('minRequiredOpeningBalance')
    expect(body).not.toHaveProperty('currency')
  })
})

describe('accountingRuleChangeNeedsMappings', () => {
  it('allows keeping the saved rule', () => {
    expect(accountingRuleChangeNeedsMappings(2, 2)).toBe(false)
    expect(accountingRuleChangeNeedsMappings(3, 3)).toBe(false)
  })

  it('allows switching to None', () => {
    expect(accountingRuleChangeNeedsMappings(2, 1)).toBe(false)
    expect(accountingRuleChangeNeedsMappings(3, 1)).toBe(false)
  })

  it('blocks switching to a rule that needs GL account mappings', () => {
    expect(accountingRuleChangeNeedsMappings(1, 2)).toBe(true)
    expect(accountingRuleChangeNeedsMappings(1, 3)).toBe(true)
    expect(accountingRuleChangeNeedsMappings(2, 4)).toBe(true)
  })

  it('allows a form that sets no rule', () => {
    expect(accountingRuleChangeNeedsMappings(2, undefined)).toBe(false)
  })
})

describe('toSavingsProductUpdateRequest', () => {
  const body = (
    form: Parameters<typeof toSavingsProductUpdateRequest>[0],
    saved?: number
  ) => JSON.parse(JSON.stringify(toSavingsProductUpdateRequest(form, saved)))

  it('sends 0 when the user cleared a saved currency multiple', () => {
    expect(body({ name: 'Basic savings' }, 5).inMultiplesOf).toBe(0)
  })

  it('sends the multiple the user set', () => {
    expect(
      body({ name: 'Basic savings', inMultiplesOf: 10 }, 5).inMultiplesOf
    ).toBe(10)
  })

  it('leaves the multiple out when the product had none', () => {
    expect(body({ name: 'Basic savings' }, undefined)).not.toHaveProperty(
      'inMultiplesOf'
    )
  })
})

describe('toSavingsProductForm currency multiple', () => {
  it('reads a stored 0 as no multiple', () => {
    const form = toSavingsProductForm({
      name: 'Basic savings',
      currency: { code: 'USD', decimalPlaces: 2, inMultiplesOf: 0 },
    } as unknown as Parameters<typeof toSavingsProductForm>[0])

    expect(form.inMultiplesOf).toBeUndefined()
  })
})

describe('edit form required fields', () => {
  it('stops a save when Decimal Places was cleared', () => {
    expect(validateSavingsProductCurrency({})).toBe(
      'Decimal Places is required.'
    )
    expect(validateSavingsProductCurrency({ digitsAfterDecimal: 0 })).toBeNull()
  })

  it('stops a save when Nominal Annual Interest was cleared', () => {
    expect(validateSavingsProductTerms({})).toBe(
      'Nominal Annual Interest is required.'
    )
    expect(
      validateSavingsProductTerms({ nominalAnnualInterestRate: 0 })
    ).toBeNull()
  })
})
