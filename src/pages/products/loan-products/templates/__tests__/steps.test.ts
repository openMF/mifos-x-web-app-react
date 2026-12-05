/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import { TEMPLATE_STEPS } from '../config/steps'

describe('TEMPLATE_STEPS for Personal Loan', () => {
  it('shows the fields the Angular Personal Loan template shows, step by step', () => {
    expect(
      Object.fromEntries(
        TEMPLATE_STEPS.map(step => [step.id, step.fields.map(f => f.key)])
      )
    ).toEqual({
      details: ['name', 'shortName', 'externalId'],
      currency: ['currencyCode'],
      terms: [
        'principal',
        'numberOfRepayments',
        'interestRatePerPeriod',
        'interestRateFrequencyType',
        'repaymentEvery',
        'repaymentFrequencyType',
        'firstRepaymentDayOfMonth',
        'secondRepaymentDayOfMonth',
      ],
      settings: [
        'amortizationType',
        'interestType',
        'interestCalculationPeriodType',
        'transactionProcessingStrategyCode',
        'graceOnPrincipalPayment',
        'graceOnInterestPayment',
        'interestFreePeriod',
      ],
      paymentAllocation: [],
      charges: [],
      accounting: [],
      review: [],
    })
  })

  it('gives every select its options, either listed or from the template', () => {
    const selects = TEMPLATE_STEPS.flatMap(step => step.fields).filter(
      field => field.type === 'select'
    )

    expect(
      selects.filter(
        field => !field.optionsFrom && !(field.options && field.options.length)
      )
    ).toEqual([])
  })

  it('uses unique step ids', () => {
    const ids = TEMPLATE_STEPS.map(step => step.id)

    expect(new Set(ids).size).toBe(ids.length)
  })
})
