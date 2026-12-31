/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import {
  buildModifyPayload,
  termsFrom,
  validationError,
  valuesFromAccount,
} from '../savings-application-form'

const account = {
  clientId: 1,
  savingsProductId: 3,
  fieldOfficerId: 0,
  externalId: 'EXT-1',
  timeline: { submittedOnDate: [2026, 12, 5] },
  nominalAnnualInterestRate: 5,
  interestCompoundingPeriodType: { id: 1, value: 'Daily' },
  interestPostingPeriodType: { id: 4, value: 'Monthly' },
  interestCalculationType: { id: 1, value: 'Daily Balance' },
  interestCalculationDaysInYearType: { id: 365, value: '365 Days' },
  minRequiredOpeningBalance: 100,
  withdrawalFeeForTransfers: false,
  allowOverdraft: false,
  enforceMinRequiredBalance: true,
  minRequiredBalance: 50,
}

describe('valuesFromAccount', () => {
  it('fills the form from the application', () => {
    expect(valuesFromAccount(account)).toMatchObject({
      productId: '3',
      submittedOnDate: '2026-12-05',
      fieldOfficerId: '',
      externalId: 'EXT-1',
      nominalAnnualInterestRate: '5',
      interestCompoundingPeriodType: '1',
      interestPostingPeriodType: '4',
      interestCalculationType: '1',
      interestCalculationDaysInYearType: '365',
      minRequiredOpeningBalance: '100',
      lockinPeriodFrequency: '',
      lockinPeriodFrequencyType: '',
      enforceMinRequiredBalance: true,
      minRequiredBalance: '50',
    })
  })

  it('keeps an assigned field officer', () => {
    expect(valuesFromAccount({ fieldOfficerId: 7 }).fieldOfficerId).toBe('7')
  })
})

describe('termsFrom', () => {
  it('takes a product template’s terms', () => {
    expect(
      termsFrom({
        nominalAnnualInterestRate: 7.5,
        allowOverdraft: true,
        overdraftLimit: 1000,
      })
    ).toMatchObject({
      nominalAnnualInterestRate: '7.5',
      allowOverdraft: true,
      overdraftLimit: '1000',
    })
  })
})

describe('validationError', () => {
  const values = valuesFromAccount(account)

  it('accepts a complete form', () => {
    expect(validationError(values)).toBeNull()
  })

  it('asks for the required fields', () => {
    expect(validationError({ ...values, submittedOnDate: '' })).toEqual({
      field: 'submittedOnDate',
      rule: 'required',
    })
    expect(
      validationError({ ...values, interestPostingPeriodType: '' })
    ).toEqual({ field: 'interestPostingPeriodType', rule: 'required' })
  })

  it('refuses negative amounts', () => {
    expect(validationError({ ...values, minRequiredBalance: '-1' })).toEqual({
      field: 'minRequiredBalance',
      rule: 'nonNegative',
    })
  })

  it('checks the overdraft terms only while overdraft is allowed', () => {
    const negative = { ...values, overdraftLimit: '-1' }
    expect(validationError({ ...negative, allowOverdraft: false })).toBeNull()
    expect(validationError({ ...negative, allowOverdraft: true })).toEqual({
      field: 'overdraftLimit',
      rule: 'nonNegative',
    })
  })
})

describe('buildModifyPayload', () => {
  it('sends the details and terms, without charges', () => {
    const payload = buildModifyPayload(valuesFromAccount(account), {
      clientId: 1,
    })
    expect(payload).toEqual({
      clientId: 1,
      productId: 3,
      submittedOnDate: '05 December 2026',
      fieldOfficerId: null,
      externalId: 'EXT-1',
      nominalAnnualInterestRate: 5,
      interestCompoundingPeriodType: 1,
      interestPostingPeriodType: 4,
      interestCalculationType: 1,
      interestCalculationDaysInYearType: 365,
      minRequiredOpeningBalance: 100,
      lockinPeriodFrequency: null,
      lockinPeriodFrequencyType: null,
      withdrawalFeeForTransfers: false,
      allowOverdraft: false,
      enforceMinRequiredBalance: true,
      minRequiredBalance: 50,
      locale: 'en',
      dateFormat: 'dd MMMM yyyy',
    })
    expect(payload).not.toHaveProperty('charges')
  })

  it('sends the overdraft terms only while overdraft is allowed', () => {
    const values = {
      ...valuesFromAccount(account),
      allowOverdraft: true,
      overdraftLimit: '500',
      nominalAnnualInterestRateOverdraft: '12',
      minOverdraftForInterestCalculation: '',
    }
    expect(buildModifyPayload(values, { clientId: 1 })).toMatchObject({
      allowOverdraft: true,
      overdraftLimit: 500,
      nominalAnnualInterestRateOverdraft: 12,
      minOverdraftForInterestCalculation: null,
    })
  })

  it('names the group for a group application', () => {
    const payload = buildModifyPayload(valuesFromAccount(account), {
      groupId: 4,
    })
    expect(payload).toMatchObject({ groupId: 4 })
    expect(payload).not.toHaveProperty('clientId')
  })
})
