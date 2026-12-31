/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import productsLocale from '@/locales/en-US/products.json'
import templateOptions from './fixtures/workingCapitalProductTemplateOptions.json'
import accrual from './fixtures/workingCapitalProductAccrual.json'
import {
  ACCOUNT_FIELDS,
  ADVANCED_TABLES,
  OVERRIDE_KEYS,
  formFromProduct,
} from '../workingCapitalProductFormUtils'
import type {
  WorkingCapitalProduct,
  WorkingCapitalProductTemplate,
} from '../workingCapitalProductsApi'

const api = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
}))

vi.mock('../workingCapitalProductsApi', () => ({
  createWorkingCapitalProduct: api.create,
  updateWorkingCapitalProduct: api.update,
}))

import WorkingCapitalProductForm from '../WorkingCapitalProductForm'

const template = {
  ...templateOptions,
  fundOptions: [{ id: 1, name: 'WC demo fund' }],
  currencyOptions: [
    {
      code: 'USD',
      name: 'US Dollar',
      decimalPlaces: 2,
      displayLabel: 'US Dollar ($)',
    },
  ],
  delinquencyBucketOptions: [{ id: 2, name: 'WC demo bucket' }],
  breachOptions: [{ id: 1, name: 'WC demo breach' }],
  nearBreachOptions: [{ id: 1, name: 'WC demo near breach' }],
  accountingMappingOptions: {
    assetAccountOptions: [{ id: 11, name: 'Cash', glCode: 'A1' }],
  },
} as unknown as WorkingCapitalProductTemplate

const Location = () => {
  const { pathname, search } = useLocation()
  return <output data-testid="location">{pathname + search}</output>
}

const renderForm = (
  props: Partial<Parameters<typeof WorkingCapitalProductForm>[0]> = {}
) =>
  render(
    <MemoryRouter initialEntries={['/form']}>
      <Routes>
        <Route
          path="/form"
          element={
            <WorkingCapitalProductForm
              mode="create"
              template={template}
              {...props}
            />
          }
        />
        <Route path="*" element={null} />
      </Routes>
      <Location />
    </MemoryRouter>
  )

const choose = (label: RegExp, option: string) => {
  const combobox = screen.getByRole('combobox', { name: label })
  fireEvent.pointerDown(combobox, { button: 0, pointerType: 'mouse' })
  fireEvent.click(screen.getByRole('option', { name: option }))
}
const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const next = () =>
  fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0])
const submit = () =>
  fireEvent.click(screen.getAllByRole('button', { name: 'Submit' })[0])

beforeAll(() => {
  if (!i18next.hasResourceBundle('en-US', 'products')) {
    i18next.addResourceBundle('en-US', 'products', productsLocale)
  }
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

/** Fills every required field, step by step, up to the Preview step */
const fillAll = () => {
  type(/^Name/, 'Merchant advance')
  type(/^Short name/, 'MA')
  next()
  choose(/^Currency\*/, 'US Dollar ($)')
  next()
  choose(/^Amortization type/, 'Effective Interest Rate')
  next()
  next() // Payment Allocation has nothing to fill
  type(/^Principal\*/, '5000')
  type(/^Period payment rate\*/, '10')
  type(/^Repayment every/, '1')
  choose(/^Repayment frequency/, 'Months')
  next()
  next() // Accounting stays off
}

// Every step is mounted at once, so each Radix select is slow to open
const SLOW = 30_000

describe('WorkingCapitalProductForm', () => {
  it(
    'stops on a step with a required field empty, and shows which',
    () => {
      renderForm()
      next()
      // Each step's footer repeats the step error
      expect(
        screen.getAllByText('Fix the highlighted fields to continue.').length
      ).toBeGreaterThan(0)
      expect(screen.getAllByText('This field is required.').length).toBe(2)
      // The star is only visual: the state and the message are on the control
      const name = screen.getByLabelText(/^Name/)
      expect(name.getAttribute('aria-required')).toBe('true')
      expect(name.getAttribute('aria-invalid')).toBe('true')
      const message = document.getElementById(
        name.getAttribute('aria-describedby') ?? ''
      )
      expect(message?.textContent).toBe('This field is required.')
    },
    SLOW
  )

  it(
    'creates a product with the strategy pricing only, and opens it',
    async () => {
      api.create.mockResolvedValue({ resourceId: 7 })
      renderForm()
      fillAll()
      submit()
      await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1))
      const payload = api.create.mock.calls[0][0]
      expect(payload).toMatchObject({
        name: 'Merchant advance',
        shortName: 'MA',
        currencyCode: 'USD',
        digitsAfterDecimal: 2,
        principal: 5000,
        paymentAmountCalculationStrategy: 'TPV',
        periodPaymentRate: 10,
        repaymentEvery: 1,
        repaymentFrequencyType: 'MONTHS',
        amortizationType: 'EIR',
        accountingRule: 'NONE',
        delinquencyBucketId: null,
        breachId: null,
      })
      expect(payload).not.toHaveProperty('annualEir')
      await waitFor(() =>
        expect(screen.getByTestId('location').textContent).toBe(
          '/products/loan-products/7/general?productType=working-capital'
        )
      )
    },
    SLOW
  )

  it(
    'shows a refused product instead of leaving the form',
    async () => {
      api.create.mockRejectedValue(new Error('boom'))
      renderForm()
      fillAll()
      submit()
      expect(
        (
          await screen.findAllByText(
            'The working capital product could not be saved.'
          )
        ).length
      ).toBeGreaterThan(0)
      expect(screen.getByTestId('location').textContent).toBe('/form')
    },
    SLOW
  )

  it(
    'asks for the required accounts once accounting is on',
    () => {
      renderForm()
      fillAll()
      fireEvent.click(screen.getAllByRole('button', { name: 'Previous' })[0])
      fireEvent.click(
        screen.getByRole('radio', {
          name: 'Accrual with deferred revenue amortization',
        })
      )
      next()
      expect(
        screen.getAllByText(/Choose the required accounts: Fund source/).length
      ).toBeGreaterThan(0)
    },
    SLOW
  )

  it(
    'drops the advanced mapping rows when accounting is turned off',
    () => {
      const product = accrual as unknown as WorkingCapitalProduct
      const initial = formFromProduct(product, template)
      renderForm({
        mode: 'edit',
        productId: 1,
        initial: {
          ...initial,
          advancedAccounting: true,
          advancedTables: {
            ...initial.advancedTables,
            paymentChannelToFundSourceMappings: [{ value: '1', account: '11' }],
          },
        },
      })
      expect(
        screen.getAllByRole('button', { name: 'Remove row' })
      ).toHaveLength(1)
      fireEvent.click(screen.getByRole('radio', { name: 'None' }))
      fireEvent.click(
        screen.getByRole('radio', {
          name: 'Accrual with deferred revenue amortization',
        })
      )
      fireEvent.click(
        screen.getByRole('checkbox', { name: 'Advanced accounting rules' })
      )
      expect(
        screen.queryAllByRole('button', { name: 'Remove row' })
      ).toHaveLength(0)
    },
    SLOW
  )

  it(
    'updates an edited product and returns to it',
    async () => {
      api.update.mockResolvedValue({ resourceId: 3 })
      const product = {
        ...(accrual as unknown as WorkingCapitalProduct),
        id: 3,
      }
      renderForm({
        mode: 'edit',
        productId: 3,
        productName: product.name,
        initial: formFromProduct(product, template),
      })
      // Every step is valid as loaded, so the last one can be reached
      for (let i = 0; i < 6; i++) next()
      submit()
      await waitFor(() => expect(api.update).toHaveBeenCalledTimes(1))
      expect(api.update.mock.calls[0][0]).toBe(3)
      expect(api.update.mock.calls[0][1]).toMatchObject({ name: product.name })
      await waitFor(() =>
        expect(screen.getByTestId('location').textContent).toBe(
          '/products/loan-products/3/general?productType=working-capital'
        )
      )
    },
    SLOW
  )
})

describe('working capital form texts', () => {
  const lookup = (key: string) =>
    key
      .split('.')
      .reduce<unknown>(
        (node, part) => (node as Record<string, unknown> | undefined)?.[part],
        productsLocale
      )

  it('has a text for every account, override, table and step the form builds a key from', () => {
    const keys = [
      ...ACCOUNT_FIELDS.map(f => `accounting.fields.${f.key}`),
      ...OVERRIDE_KEYS.map(k => `settings.overrides.${k}`),
      ...ADVANCED_TABLES.flatMap(t => [
        `accounting.tables.${t.key}`,
        `accounting.tableColumns.${t.key}`,
      ]),
      ...['create', 'edit', 'clone'].flatMap(m => [
        `heading.${m}`,
        `crumb.${m}`,
      ]),
      ...['NONE', 'ACC_DEF_REV_AM'].map(r => `accounting.rules.${r}`),
      ...[
        'required',
        'min',
        'greaterThanZero',
        'withinBounds',
        'maxDecimals',
        'tooLarge',
        'notANumber',
      ].map(e => `errors.${e}`),
    ]
    for (const key of keys) {
      expect(typeof lookup(`workingCapitalProducts.form.${key}`), key).toBe(
        'string'
      )
    }
  })
})
