/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, render, screen, within } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import productsLocale from '@/locales/en-US/products.json'
import WorkingCapitalProductSummary from '../WorkingCapitalProductSummary'
import type { WorkingCapitalProduct } from '../workingCapitalProductsApi'
import accrualProduct from './fixtures/workingCapitalProductAccrual.json'
import fullProduct from './fixtures/workingCapitalProductFull.json'

// Products as GET /v1/working-capital-loan-products/{id} returned them
const accrual = accrualProduct as WorkingCapitalProduct
const full = fullProduct as WorkingCapitalProduct

const accountLabel = (
  key: keyof typeof productsLocale.loanProductAccounting.fields
) => productsLocale.loanProductAccounting.fields[key]

const renderSummary = (product: WorkingCapitalProduct) =>
  render(<WorkingCapitalProductSummary product={product} />)

/** The rows under a section heading */
const section = (title: string) =>
  within(
    screen.getByRole('heading', { level: 2, name: title })
      .nextElementSibling as HTMLElement
  )

/** The value next to a row's label in a section */
const value = (sectionTitle: string, label: string) => {
  const labels = section(sectionTitle)
    .queryAllByText(`${label}:`)
    .filter(element => element.tagName === 'DIV')
  return labels.length === 1
    ? labels[0].nextElementSibling?.textContent
    : `${labels.length} rows labelled ${label}`
}

const has = (sectionTitle: string, label: string) =>
  section(sectionTitle)
    .queryAllByText(`${label}:`)
    .some(element => element.tagName === 'DIV')

beforeAll(() => {
  if (!i18next.hasResourceBundle('en-US', 'products')) {
    i18next.addResourceBundle('en-US', 'products', productsLocale)
  }
})

afterEach(cleanup)

describe('WorkingCapitalProductSummary details', () => {
  it('lists every detail a product sets', () => {
    renderSummary(full)

    expect(value('Details', 'Short name')).toBe('WCDF')
    expect(value('Details', 'External id')).toBe('wc-demo-full')
    expect(value('Details', 'Fund')).toBe('WC demo fund')
    expect(value('Details', 'Start date')).not.toBe('—')
    expect(value('Details', 'Close date')).not.toBe('—')
    expect(value('Details', 'Description')).toBe(full.description)
    expect(value('Currency', 'Currency')).toBe('USD')
    expect(value('Currency', 'Decimal places')).toBe('2')
    expect(value('Currency', 'Currency in multiples of')).toBe('1')
  })

  it('leaves out the optional details a product does not set', () => {
    renderSummary(accrual)

    for (const label of ['External id', 'Fund', 'Start date', 'Close date']) {
      expect(has('Details', label)).toBe(false)
    }
  })
})

describe('WorkingCapitalProductSummary terms', () => {
  it('shows the annual EIR range for the ANNUAL_EIR strategy', () => {
    renderSummary(full)

    expect(value('Terms', 'Principal')).toBe(
      '50,000.00 (Min 1,000.00 : Max 250,000.00)'
    )
    expect(value('Terms', 'Payment amount calculation strategy')).toBe(
      'Annual EIR'
    )
    expect(value('Terms', 'Annual EIR')).toBe('12.5 % (Min 5 : Max 24.75)')
    expect(has('Terms', 'Period payment rate')).toBe(false)
    expect(has('Terms', 'Payment amount')).toBe(false)
  })

  it('shows the period payment rate for TPV, a missing limit as the default', () => {
    renderSummary(accrual)

    expect(value('Terms', 'Payment amount calculation strategy')).toBe(
      'Total payment volume'
    )
    expect(value('Terms', 'Period payment rate')).toBe(
      '1.00 (Min 1.00 : Max 1.00)'
    )
    expect(has('Terms', 'Annual EIR')).toBe(false)
  })

  it('shows the payment amount range for the PAYMENT_AMOUNT strategy', () => {
    renderSummary({
      ...accrual,
      paymentAmountCalculationStrategy: {
        id: 'PAYMENT_AMOUNT',
        code: 'PAYMENT_AMOUNT',
        value: 'Payment Amount',
      },
      minPaymentAmount: 10,
      paymentAmount: 20,
      maxPaymentAmount: 30,
    })

    expect(value('Terms', 'Payment amount')).toBe(
      '20.00 (Min 10.00 : Max 30.00)'
    )
    expect(has('Terms', 'Period payment rate')).toBe(false)
  })

  it('shows the breach, near breach and breach grace settings', () => {
    renderSummary(full)

    expect(value('Terms', 'Discount')).toBe('250.00')
    const breach = value('Terms', 'Breach')
    expect(breach).toContain('WC demo breach')
    expect(breach).toContain('30 Days')
    expect(breach).toContain('Percentage')
    expect(breach).toContain('5.00')
    expect(value('Terms', 'Enable near breach')).toBe('Yes')
    const nearBreach = value('Terms', 'Near breach')
    expect(nearBreach).toContain('WC demo near breach')
    expect(nearBreach).toContain('7 Days')
    expect(nearBreach).toContain('80.00 %')
    expect(value('Terms', 'Breach grace days')).toBe('5')
    expect(value('Terms', 'Breach start type')).toBe('Disbursement')
    expect(value('Terms', 'Repay every')).toBe('1 Months')
  })

  it('leaves out the breach settings while no breach is set', () => {
    renderSummary(accrual)

    expect(value('Terms', 'Breach')).toBe('—')
    expect(value('Terms', 'Enable near breach')).toBe('No')
    expect(has('Terms', 'Near breach')).toBe(false)
    expect(has('Terms', 'Breach grace days')).toBe(false)
    expect(has('Terms', 'Breach start type')).toBe(false)
  })
})

describe('WorkingCapitalProductSummary settings', () => {
  it('shows each payment allocation with translated names, in order', () => {
    renderSummary(full)

    expect(value('Settings', 'Amortization')).toBe('Effective interest rate')
    expect(value('Settings', 'Net present value day count')).toBe('365')

    const allocations = section('Settings').getAllByRole('group')
    expect(
      allocations.map(group => group.querySelector('summary')?.textContent)
    ).toEqual(['Transaction type: Repayment', 'Transaction type: Default'])
    const rules = within(allocations[1])
      .getAllByRole('row')
      .slice(1)
      .map(row => row.textContent)
    expect(rules[0]).toBe('1Due penalty')
    expect(rules[5]).toBe('6In advance principal')
  })
})

describe('WorkingCapitalProductSummary moratorium', () => {
  it('shows the delinquency bucket settings and each override', () => {
    renderSummary(full)

    expect(value('Moratorium', 'Delinquency bucket')).toBe('WC demo bucket')
    expect(value('Moratorium', 'Enable installment level delinquency')).toBe(
      'No'
    )
    expect(value('Moratorium', 'Delinquency grace days')).toBe('3')
    expect(value('Moratorium', 'Delinquency start type')).toBe('Loan creation')
    expect(
      value(
        'Moratorium',
        'Allow overriding select terms and settings in loan accounts'
      )
    ).toBe('Yes')
    expect(value('Moratorium', 'Breach')).toBe('Yes')
    expect(value('Moratorium', 'Delinquency bucket classification')).toBe('Yes')
    expect(value('Moratorium', 'Discount default')).toBe('No')
    expect(value('Moratorium', 'Period payment frequency')).toBe('Yes')
    expect(value('Moratorium', 'Period payment frequency type')).toBe('No')
  })

  it('shows Unassigned and no override rows when none apply', () => {
    renderSummary(accrual)

    expect(value('Moratorium', 'Delinquency bucket')).toBe('Unassigned')
    expect(has('Moratorium', 'Enable installment level delinquency')).toBe(
      false
    )
    expect(
      value(
        'Moratorium',
        'Allow overriding select terms and settings in loan accounts'
      )
    ).toBe('No')
    expect(has('Moratorium', 'Discount default')).toBe(false)
  })
})

describe('WorkingCapitalProductSummary accounting', () => {
  it('lists no accounts for a product without accounting', () => {
    renderSummary(full)

    expect(value('Accounting', 'Type')).toBe('No accounting')
    expect(has('Accounting', accountLabel('fundSource'))).toBe(false)
  })

  it('lists the accrual accounts by section, with goodwill accounts once mapped', () => {
    renderSummary(accrual)

    expect(value('Accounting', 'Type')).toBe(
      'Accrual with deferred revenue amortization'
    )
    expect(
      section('Accounting')
        .getAllByRole('heading', { level: 3 })
        .map(heading => heading.textContent)
    ).toEqual([
      'Assets / Liabilities',
      'Assets',
      'Income',
      'Expenses',
      'Liabilities',
    ])
    expect(value('Accounting', accountLabel('fundSource'))).toBe(
      'WC demo - Fund source (WCD01)'
    )
    expect(value('Accounting', accountLabel('feesReceivable'))).toBe(
      'WC demo - Fees receivable (WCD04)'
    )
    expect(value('Accounting', accountLabel('incomeFromDiscountFee'))).toBe(
      'WC demo - Discount fee income (WCD06)'
    )
    expect(
      value('Accounting', accountLabel('incomeFromGoodwillCreditFees'))
    ).toBe('WC demo - Goodwill credit fee income (WCD10)')
    expect(value('Accounting', accountLabel('goodwillCreditExpense'))).toBe(
      'WC demo - Goodwill credit expense (WCD13)'
    )
    expect(value('Accounting', accountLabel('deferredIncomeLiability'))).toBe(
      'WC demo - Deferred income (WCD15)'
    )
    // Not mapped on this product, so not listed
    expect(
      has('Accounting', accountLabel('incomeFromGoodwillCreditInterest'))
    ).toBe(false)
    expect(has('Accounting', accountLabel('chargeOffExpense'))).toBe(false)
  })

  it('marks an account every accounting product lists as Not mapped', () => {
    const { writeOffAccount: _writeOff, ...mappings } =
      accrual.accountingMappings ?? {}
    renderSummary({ ...accrual, accountingMappings: mappings })

    expect(value('Accounting', accountLabel('lossesWrittenOff'))).toBe(
      'Not mapped'
    )
  })
})
