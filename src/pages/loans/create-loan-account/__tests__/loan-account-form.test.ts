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
  buildLoanAccountRequest,
  chargeNeedsDate,
  createInitialForm,
  loanTerm,
  repaymentFrequencyOptions,
  type LoanAccountTemplate,
} from '../loan-account-form'

const productTemplate: LoanAccountTemplate = {
  loanOfficerId: 12,
  principal: 10000,
  numberOfRepayments: 12,
  repaymentEvery: 1,
  repaymentFrequencyType: { id: 2, value: 'Months' },
  interestRatePerPeriod: 12,
  amortizationType: { id: 1 },
  interestType: { id: 0 },
  interestCalculationPeriodType: { id: 1 },
  transactionProcessingStrategyCode: 'mifos-standard-strategy',
  charges: [
    {
      chargeId: 4,
      name: 'Disbursement fee',
      amount: 100,
      chargeTimeType: { id: 1, code: 'chargeTimeType.disbursement' },
    },
    {
      chargeId: 18,
      name: 'Dated fee',
      amount: 50,
      chargeTimeType: { id: 2, code: 'chargeTimeType.specifiedDueDate' },
    },
  ],
}

const filledForm = () => ({
  ...applyProductTemplate(createInitialForm('2026-12-05'), productTemplate),
  productId: 1,
})

describe('applyProductTemplate', () => {
  it('fills the terms and the charges with the product defaults', () => {
    const form = filledForm()

    expect(form).toMatchObject({
      loanOfficerId: 12,
      principal: 10000,
      numberOfRepayments: 12,
      repaymentEvery: 1,
      repaymentFrequencyType: 2,
      interestRatePerPeriod: 12,
      amortizationType: 1,
      interestType: 0,
      interestCalculationPeriodType: 1,
      transactionProcessingStrategyCode: 'mifos-standard-strategy',
    })
    expect(form.charges.map(charge => charge.chargeId)).toEqual([4, 18])
  })

  it('leaves the frequency empty for a semi monthly product', () => {
    const form = applyProductTemplate(createInitialForm('2026-12-05'), {
      ...productTemplate,
      repaymentFrequencyType: { id: 6, value: 'Semi Monthly' },
    })

    expect(form.repaymentFrequencyType).toBeUndefined()
  })
})

describe('repaymentFrequencyOptions', () => {
  it('does not offer semi monthly', () => {
    const options = repaymentFrequencyOptions({
      repaymentFrequencyTypeOptions: [
        { id: 0, value: 'Days' },
        { id: 6, value: 'Semi Monthly' },
        { id: 2, value: 'Months' },
      ],
    })

    expect(options.map(option => option.id)).toEqual([0, 2])
  })
})

describe('loanTerm', () => {
  it('is the number of repayments times repaid every', () => {
    expect(
      loanTerm({ ...filledForm(), numberOfRepayments: 6, repaymentEvery: 2 })
    ).toBe(12)
    expect(
      loanTerm({ ...filledForm(), repaymentEvery: undefined })
    ).toBeUndefined()
  })
})

describe('buildLoanAccountRequest', () => {
  it('builds an individual loan for the client', () => {
    const form = filledForm()
    form.charges[1].dueDate = '2026-12-20'

    expect(buildLoanAccountRequest(form, 760)).toEqual({
      clientId: 760,
      productId: 1,
      loanType: 'individual',
      submittedOnDate: '2026-12-05',
      expectedDisbursementDate: '2026-12-05',
      principal: 10000,
      loanTermFrequency: 12,
      loanTermFrequencyType: 2,
      numberOfRepayments: 12,
      repaymentEvery: 1,
      repaymentFrequencyType: 2,
      interestRatePerPeriod: 12,
      amortizationType: 1,
      interestType: 0,
      interestCalculationPeriodType: 1,
      transactionProcessingStrategyCode: 'mifos-standard-strategy',
      loanOfficerId: 12,
      charges: [
        { chargeId: 4, amount: 100 },
        { chargeId: 18, amount: 50, dueDate: '2026-12-20' },
      ],
      locale: 'en',
      dateFormat: 'yyyy-MM-dd',
    })
  })

  it('leaves out the optional fields that are not filled in', () => {
    const request = buildLoanAccountRequest(
      { ...filledForm(), loanOfficerId: undefined, externalId: '  ' },
      760
    )

    expect(request).not.toHaveProperty('loanOfficerId')
    expect(request).not.toHaveProperty('loanPurposeId')
    expect(request).not.toHaveProperty('fundId')
    expect(request).not.toHaveProperty('externalId')
  })
})

describe('chargeNeedsDate', () => {
  it('is only true for a charge on a specified due date', () => {
    const [disbursement, dated] = filledForm().charges

    expect(chargeNeedsDate(disbursement)).toBe(false)
    expect(chargeNeedsDate(dated)).toBe(true)
  })
})
