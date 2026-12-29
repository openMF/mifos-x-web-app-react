/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'

import {
  allowsFloatingRateChoice,
  applyProductTemplate,
  buildLoanAccountRequest,
  chargeNeedsDate,
  createInitialForm,
  isPendingApproval,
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

describe('the product default fund', () => {
  it('is taken from the template', () => {
    const form = applyProductTemplate(createInitialForm('2026-12-05'), {
      ...productTemplate,
      fundId: 3,
    })

    expect(form.fundId).toBe(3)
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

const floatingTemplate: LoanAccountTemplate = {
  ...productTemplate,
  isLoanProductLinkedToFloatingRate: true,
  interestRatePerPeriod: undefined,
  interestRateDifferential: 2,
}

describe('a product on a floating rate', () => {
  it('takes the differential and leaves the rate per period unset', () => {
    const form = applyProductTemplate(
      createInitialForm('2026-12-05'),
      floatingTemplate
    )

    expect(form.interestRateDifferential).toBe(2)
    expect(form.interestRatePerPeriod).toBeUndefined()
  })

  it('sends the differential instead of the rate per period', () => {
    const request = buildLoanAccountRequest(
      {
        ...applyProductTemplate(
          createInitialForm('2026-12-05'),
          floatingTemplate
        ),
        productId: 1,
      },
      7
    )

    // Fineract refuses interestRatePerPeriod for these products
    expect(request).not.toHaveProperty('interestRatePerPeriod')
    expect(request).toMatchObject({
      interestRateDifferential: 2,
      isFloatingInterestRate: false,
    })
  })

  it('sends the floating rate the officer chose', () => {
    const request = buildLoanAccountRequest(
      {
        ...applyProductTemplate(
          createInitialForm('2026-12-05'),
          floatingTemplate
        ),
        productId: 1,
        isFloatingInterestRate: true,
      },
      7
    )

    expect(request).toMatchObject({ isFloatingInterestRate: true })
  })

  it('clears the choice when the officer moves to another product', () => {
    const ticked = {
      ...applyProductTemplate(createInitialForm('2026-12-05'), {
        ...floatingTemplate,
        isFloatingInterestRate: true,
      }),
      productId: 1,
      isFloatingInterestRate: true,
    }

    // moving to a product that does not allow the calculation, which
    // Fineract would refuse a true value for
    const moved = applyProductTemplate(ticked, floatingTemplate)
    expect(moved.isFloatingInterestRate).toBe(false)
    expect(buildLoanAccountRequest(moved, 7)).toMatchObject({
      isFloatingInterestRate: false,
    })

    // and moving to a product that is not on a floating rate at all
    const plain = applyProductTemplate(ticked, productTemplate)
    expect(plain.isFloatingInterestRate).toBeUndefined()
    expect(buildLoanAccountRequest(plain, 7)).not.toHaveProperty(
      'isFloatingInterestRate'
    )
  })

  it('offers the choice only when the product allows the calculation', () => {
    expect(
      allowsFloatingRateChoice({
        ...floatingTemplate,
        isFloatingInterestRate: true,
      })
    ).toBe(true)
    // Fineract refuses a true value for this one
    expect(
      allowsFloatingRateChoice({
        ...floatingTemplate,
        isFloatingInterestRate: false,
      })
    ).toBe(false)
    expect(allowsFloatingRateChoice(productTemplate)).toBe(false)
  })
})

describe('isPendingApproval', () => {
  it('is true when Fineract rolled the loan back for a checker', () => {
    expect(
      isPendingApproval({ commandId: 112, rollbackTransaction: true })
    ).toBe(true)
  })

  it('is true when only a command came back and no loan', () => {
    expect(isPendingApproval({ commandId: 112 })).toBe(true)
  })

  it('is false when the loan was created', () => {
    expect(
      isPendingApproval({ loanId: 1, resourceId: 1, commandId: 112 })
    ).toBe(false)
  })

  it('is false when there is nothing to read', () => {
    expect(isPendingApproval(undefined)).toBe(false)
    expect(isPendingApproval('created')).toBe(false)
  })
})

describe('chargeNeedsDate', () => {
  it('is only true for a charge on a specified due date', () => {
    const [disbursement, dated] = filledForm().charges

    expect(chargeNeedsDate(disbursement)).toBe(false)
    expect(chargeNeedsDate(dated)).toBe(true)
  })
})
