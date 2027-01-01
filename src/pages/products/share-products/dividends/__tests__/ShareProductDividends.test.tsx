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
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import commonLocale from '@/locales/en-US/common.json'
import productsLocale from '@/locales/en-US/products.json'
import es from '@/locales/es-ES/products.json'
import fr from '@/locales/fr-FR/products.json'
import it_ from '@/locales/it-IT/products.json'
import { routePermission } from '@/lib/route-permissions'

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  granted: ['ALL_FUNCTIONS'],
}))

vi.mock('@/lib/axios', () => ({
  default: { get: mocks.get, post: mocks.post },
}))
vi.mock('@/lib/business-date', () => ({
  businessDateInputValue: async () => '2025-06-30',
}))
vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({
    can: (permission: string) =>
      mocks.granted.includes('ALL_FUNCTIONS') ||
      mocks.granted.includes(permission),
  }),
}))

import CreateShareProductDividend from '../CreateShareProductDividend'
import ShareProductDividends from '../ShareProductDividends'

vi.setConfig({ testTimeout: 30000 })

const LIST = '/products/share-products/1/dividends'
const usd = { code: 'USD', decimalPlaces: 2, inMultiplesOf: 1 }
const yen = { code: 'JPY', decimalPlaces: 0, inMultiplesOf: 100 }

// As Fineract answered for a product with one shareholder
const dividend = (id: number, amount: number, status = 'initiated') => ({
  id,
  productData: { id: 1, name: 'Member Shares' },
  amount,
  status: {
    id: status === 'initiated' ? 100 : 300,
    code: `shareAccountDividendStatusType.${status}`,
    value: `Dividend ${status}`,
  },
  dividendPeriodStartDate: [2025, 2, 1],
  dividendPeriodEndDate: [2025, 3, 1],
})
const refusal = (code: string, message: string) => ({
  response: {
    data: {
      defaultUserMessage: 'Errors contain reason for domain rule violation.',
      errors: [
        { userMessageGlobalisationCode: code, defaultUserMessage: message },
      ],
    },
  },
})

let stored: ReturnType<typeof dividend>[]
let currency: typeof usd

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/products/share-products/:id/dividends"
          element={<ShareProductDividends />}
        />
        <Route
          path="/products/share-products/:id/dividends/create"
          element={<CreateShareProductDividend />}
        />
      </Routes>
    </MemoryRouter>
  )

const rows = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map(row =>
      within(row)
        .getAllByRole('cell')
        .map(cell => cell.textContent)
    )

const fill = (values: Record<string, string>) =>
  Object.entries(values).forEach(([label, value]) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  )
const submit = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
const errors = () =>
  screen.queryAllByRole('alert').map(alert => alert.textContent)

const period = {
  'Period Start Date*': '2025-02-01',
  'Period End Date*': '2025-03-01',
}

beforeAll(async () => {
  if (!i18next.isInitialized) await i18next.init({ lng: 'en-US' })
  i18next.addResourceBundle('en-US', 'products', productsLocale, true, true)
  i18next.addResourceBundle('en-US', 'common', commonLocale, true, true)
  await i18next.changeLanguage('en-US')
})

beforeEach(() => {
  mocks.granted = ['ALL_FUNCTIONS']
  stored = [dividend(1, 50.25, 'approved'), dividend(2, 1000)]
  currency = usd
  mocks.get.mockImplementation(
    async (url: string, config?: { params?: Record<string, unknown> }) => {
      if (url === 'v1/products/share/1')
        return { data: { id: 1, name: 'Member Shares', currency } }
      const { offset, limit, orderBy, sortOrder } = config?.params ?? {}
      const sorted =
        orderBy === 'id' && sortOrder === 'DESC'
          ? [...stored].reverse()
          : stored
      const from = Number(offset ?? 0)
      return {
        data: {
          totalFilteredRecords: stored.length,
          pageItems: sorted.slice(from, from + Number(limit ?? 10)),
        },
      }
    }
  )
  mocks.post.mockResolvedValue({ data: { resourceId: 1, subResourceId: 3 } })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

describe('share product dividends', () => {
  it('lists the newest dividend first, with its period, amount and status', async () => {
    renderAt(LIST)
    await screen.findByText('Initiated')
    expect(rows()).toEqual([
      ['February 01, 2025', 'March 01, 2025', '1,000.00 USD', 'Initiated'],
      ['February 01, 2025', 'March 01, 2025', '50.25 USD', 'Approved'],
    ])
  })

  it('asks Fineract for each page, past its default of 10', async () => {
    stored = Array.from({ length: 12 }, (_, i) => dividend(i + 1, i + 1))
    renderAt(LIST)
    await screen.findByText('12.00 USD')
    expect(rows()).toHaveLength(10)

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    // The first page must not pass for the second while it loads
    expect(screen.queryByText('12.00 USD')).toBeNull()
    await screen.findByText('1.00 USD')
    expect(rows().map(row => row[2])).toEqual(['2.00 USD', '1.00 USD'])
    expect(
      screen.getByRole('button', { name: 'Next' }).hasAttribute('disabled')
    ).toBe(true)
  })

  it('tells an empty list from one that failed to load, and retries', async () => {
    mocks.get.mockRejectedValueOnce(new Error('Network Error'))
    renderAt(LIST)
    await screen.findByText('The dividends could not be loaded.')
    expect(screen.queryByText('No dividends yet.')).toBeNull()

    stored = []
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByText('No dividends yet.')
    expect(errors()).toEqual([])
  })

  it('offers a new dividend only to a role that may create one', async () => {
    mocks.granted = ['READ_DIVIDEND_SHAREPRODUCT']
    renderAt(LIST)
    await screen.findByText('Initiated')
    expect(screen.queryByText('Initiate Dividend')).toBeNull()
    expect(routePermission(LIST)).toBe('READ_DIVIDEND_SHAREPRODUCT')
    expect(routePermission(`${LIST}/create`)).toBe(
      'CREATE_DIVIDEND_SHAREPRODUCT'
    )
  })
})

describe('initiate dividend', () => {
  const open = async () => {
    renderAt(`${LIST}/create`)
    await screen.findByRole('button', { name: 'Submit' })
  }

  it('sends the dividend and returns to the list', async () => {
    await open()
    fill({ ...period, 'Amount (USD)*': '50.25' })
    submit()
    await screen.findByText('Dividend initiated.')
    expect(mocks.post.mock.calls).toEqual([
      [
        'v1/shareproduct/1/dividend',
        {
          dividendPeriodStartDate: '2025-02-01',
          dividendPeriodEndDate: '2025-03-01',
          dividendAmount: '50.25',
          dateFormat: 'yyyy-MM-dd',
          locale: 'en',
        },
      ],
    ])
  })

  it('says so when maker-checker only queued the dividend', async () => {
    mocks.post.mockResolvedValue({
      data: { commandId: 30, resourceId: 1, rollbackTransaction: true },
    })
    await open()
    fill({ ...period, 'Amount (USD)*': '50' })
    submit()
    await screen.findByText('Dividend sent for approval.')
  })

  it('asks for every field', async () => {
    await open()
    submit()
    expect(errors()).toEqual(Array(3).fill('This field is required.'))
    expect(mocks.post).not.toHaveBeenCalled()
  })

  it.each([
    ['2025-03-01', '2025-03-01', 'The end date must be after the start date.'],
    ['2025-03-02', '2025-03-01', 'The end date must be after the start date.'],
    ['2025-06-01', '2025-07-01', 'The end date can’t be in the future.'],
  ])('refuses the period %s to %s', async (start, end, message) => {
    await open()
    fill({
      'Period Start Date*': start,
      'Period End Date*': end,
      'Amount (USD)*': '50',
    })
    submit()
    expect(errors()).toEqual([message])
    expect(mocks.post).not.toHaveBeenCalled()
  })

  it.each([
    ['0', usd, /above 0/],
    ['-5', usd, /above 0/],
    ['abc', usd, /above 0/],
    // Fineract would store 1.00
    ['1.005', usd, /up to 2 decimals/],
    ['150', yen, /multiple of 100/],
  ])('refuses the amount %s', async (amount, money, message) => {
    currency = money
    await open()
    fill({ ...period, [`Amount (${money.code})*`]: amount })
    submit()
    expect(errors()).toEqual([expect.stringMatching(message)])
    expect(mocks.post).not.toHaveBeenCalled()
  })

  it('explains that nobody held shares, and keeps the form', async () => {
    mocks.post.mockRejectedValue(
      refusal(
        'error.msg.shareproduct.shareaccounts.not.defined',
        ' No Share Accounts found for this prodct 1'
      )
    )
    await open()
    fill({ ...period, 'Amount (USD)*': '50' })
    submit()
    await waitFor(() =>
      expect(errors()).toEqual([
        'No client held shares of this product long enough in this period.',
      ])
    )
    expect(
      (screen.getByLabelText('Amount (USD)*') as HTMLInputElement).value
    ).toBe('50')
  })

  it('sends one dividend for a double click', async () => {
    mocks.post.mockReturnValue(new Promise(() => {}))
    await open()
    fill({ ...period, 'Amount (USD)*': '50' })
    submit()
    fireEvent.submit(screen.getByLabelText('Amount (USD)*').closest('form')!)
    expect(mocks.post).toHaveBeenCalledTimes(1)
  })
})

describe('dividend translations', () => {
  const shape = (value: unknown, prefix = ''): Record<string, string[]> =>
    typeof value === 'string'
      ? { [prefix]: (value.match(/{{\w+}}/g) ?? []).sort() }
      : Object.assign(
          {},
          ...Object.entries(value as object).map(([key, child]) =>
            shape(child, `${prefix}.${key}`)
          )
        )

  it.each([
    ['es-ES', es],
    ['fr-FR', fr],
    ['it-IT', it_],
  ])('%s has the English keys and placeholders', (_locale, catalogue) => {
    expect(shape(catalogue.shareDividends)).toEqual(
      shape(productsLocale.shareDividends)
    )
  })
})
