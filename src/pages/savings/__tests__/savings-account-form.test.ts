/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'

import {
  applyProductTemplate,
  buildSavingsAccountRequest,
  chargesError,
  createInitialForm,
  termsError,
  toAccountCharge,
  type SavingsAccountTemplate,
} from '../savings-account-form'

const timeType = (code: string) => ({ id: 1, code: `chargeTimeType.${code}` })

// What Fineract answers for a product with an annual fee
const template: SavingsAccountTemplate = {
  currency: { code: 'USD', decimalPlaces: 2 },
  nominalAnnualInterestRate: 5,
  interestCompoundingPeriodType: { id: 1, value: 'Daily' },
  interestPostingPeriodType: { id: 4, value: 'Monthly' },
  interestCalculationType: { id: 1, value: 'Daily Balance' },
  interestCalculationDaysInYearType: { id: 365, value: '365 Days' },
  charges: [
    {
      chargeId: 7,
      name: 'Annual Fee',
      amount: 25,
      chargeTimeType: timeType('annualFee'),
      feeOnMonthDay: [3, 15],
    },
  ],
}

const form = {
  ...applyProductTemplate(
    { ...createInitialForm('2026-12-24'), productId: 1, externalId: ' S-1 ' },
    template
  ),
}

describe('savings account form', () => {
  it('starts with the terms and charges of the product', () => {
    expect(form.nominalAnnualInterestRate).toBe(5)
    expect(form.interestCalculationDaysInYearType).toBe(365)
    expect(form.charges).toHaveLength(1)
    expect(form.charges[0]).toMatchObject({ chargeId: 7, amount: 25 })
    expect(form.charges[0].date).toMatch(/^\d{4}-03-15$/)
  })

  it('replaces the charges and officer of a product picked before', () => {
    const other = applyProductTemplate(
      { ...form, productId: 2, fieldOfficerId: 3 },
      { nominalAnnualInterestRate: 1 }
    )
    expect(other.productId).toBe(2)
    expect(other.charges).toEqual([])
    expect(other.fieldOfficerId).toBeUndefined()
    expect(other.externalId).toBe(' S-1 ')
  })

  it('sends the product charges with a yearly date', () => {
    expect(buildSavingsAccountRequest(form, { clientId: 9 }, template)).toEqual(
      {
        clientId: 9,
        productId: 1,
        submittedOnDate: '24 December 2026',
        externalId: 'S-1',
        nominalAnnualInterestRate: 5,
        interestCompoundingPeriodType: 1,
        interestPostingPeriodType: 4,
        interestCalculationType: 1,
        interestCalculationDaysInYearType: 365,
        withdrawalFeeForTransfers: false,
        allowOverdraft: false,
        enforceMinRequiredBalance: false,
        charges: [{ chargeId: 7, amount: 25, feeOnMonthDay: '15 March' }],
        dateFormat: 'dd MMMM yyyy',
        monthDayFormat: 'dd MMMM',
        locale: 'en',
      }
    )
  })

  it('sends a full due date for a charge due on one date', () => {
    const request = buildSavingsAccountRequest(
      {
        ...form,
        charges: [
          {
            chargeId: 8,
            amount: 10,
            timeType: timeType('specifiedDueDate'),
            date: '2027-01-05',
          },
        ],
      },
      { groupId: 4 },
      template
    )
    expect(request).toMatchObject({ groupId: 4 })
    expect(request.charges).toEqual([
      { chargeId: 8, amount: 10, dueDate: '05 January 2027' },
    ])
  })

  it('sends the overdraft terms only while overdraft is allowed', () => {
    const withLimit = { ...form, overdraftLimit: 500 }
    expect(
      buildSavingsAccountRequest(withLimit, { clientId: 9 }, template)
    ).not.toHaveProperty('overdraftLimit')
    expect(
      buildSavingsAccountRequest(
        { ...withLimit, allowOverdraft: true },
        { clientId: 9 },
        template
      )
    ).toMatchObject({ allowOverdraft: true, overdraftLimit: 500 })
  })

  it('sends null for a term of the product the user cleared', () => {
    const product: SavingsAccountTemplate = {
      ...template,
      minRequiredBalance: 50,
      overdraftLimit: 500,
      allowOverdraft: true,
      lockinPeriodFrequency: 12,
      lockinPeriodFrequencyType: { id: 2 },
    }
    const filled = applyProductTemplate(form, product)
    const request = buildSavingsAccountRequest(
      {
        ...filled,
        minRequiredBalance: undefined,
        overdraftLimit: undefined,
        lockinPeriodFrequency: undefined,
      },
      { clientId: 9 },
      product
    )
    expect(request).toMatchObject({
      minRequiredBalance: null,
      overdraftLimit: null,
      lockinPeriodFrequency: null,
      lockinPeriodFrequencyType: null,
    })
    expect(request).not.toHaveProperty('minRequiredOpeningBalance')
  })

  it('sends the lock-in period only when it was changed', () => {
    const product: SavingsAccountTemplate = {
      ...template,
      lockinPeriodFrequency: 12,
      lockinPeriodFrequencyType: { id: 2 },
    }
    const filled = applyProductTemplate(form, product)
    const send = (changes: object) =>
      buildSavingsAccountRequest(
        { ...filled, ...changes },
        { clientId: 9 },
        product
      )
    expect(send({})).not.toHaveProperty('lockinPeriodFrequency')
    expect(send({})).not.toHaveProperty('lockinPeriodFrequencyType')
    expect(send({ lockinPeriodFrequency: 2 })).toMatchObject({
      lockinPeriodFrequency: 2,
      lockinPeriodFrequencyType: 2,
    })
  })

  it('keeps a yearly charge due on 29 February', () => {
    const charge = {
      feeOnMonthDay: [2, 29],
      chargeTimeType: timeType('annualFee'),
    }
    const row = toAccountCharge(charge, 7, 2027)
    expect(row.date).toBe('2028-02-29')
    expect(
      buildSavingsAccountRequest(
        { ...form, charges: [row] },
        { clientId: 9 },
        template
      ).charges[0]
    ).toMatchObject({ feeOnMonthDay: '29 February' })
  })

  it('finds missing and negative terms', () => {
    expect(termsError(form)).toBeNull()
    expect(
      termsError({ ...form, nominalAnnualInterestRate: undefined })
    ).toEqual({ field: 'nominalAnnualInterestRate', rule: 'required' })
    expect(termsError({ ...form, lockinPeriodFrequency: 3 })).toEqual({
      field: 'lockinPeriodFrequencyType',
      rule: 'required',
    })
    expect(termsError({ ...form, minRequiredBalance: -1 })).toEqual({
      field: 'minRequiredBalance',
      rule: 'nonNegative',
    })
    // hidden, so it is not sent and must not block the form
    expect(termsError({ ...form, overdraftLimit: -1 })).toBeNull()
  })

  it('finds a charge without a valid amount or a date', () => {
    const [charge] = form.charges
    const withCharge = (changes: object) =>
      chargesError({ ...form, charges: [{ ...charge, ...changes }] })
    expect(withCharge({})).toBeNull()
    expect(withCharge({ amount: undefined })?.rule).toBe('chargeAmount')
    expect(withCharge({ amount: 0 })?.rule).toBe('chargeAmount')
    expect(withCharge({ amount: -5 })?.rule).toBe('chargeAmount')
    expect(withCharge({ date: '' })?.rule).toBe('chargeDate')
  })

  it('finds a repeating charge without a valid interval', () => {
    const [charge] = form.charges
    const withInterval = (feeInterval?: number, code = 'monthlyFee') =>
      chargesError({
        ...form,
        charges: [{ ...charge, timeType: timeType(code), feeInterval }],
      })
    expect(withInterval(2)).toBeNull()
    expect(withInterval(undefined)?.rule).toBe('chargeInterval')
    expect(withInterval(0, 'weeklyFee')?.rule).toBe('chargeInterval')
    expect(withInterval(13)?.rule).toBe('chargeInterval')
    expect(withInterval(1.5)?.rule).toBe('chargeInterval')
    expect(withInterval(undefined, 'annualFee')).toBeNull()
  })
})
