/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import productsLocale from '@/locales/en-US/products.json'
import { formatDate } from '@/lib/date-utils'

const templates = vi.hoisted(() => ({ active: false }))
const permissions = vi.hoisted(() => ({ granted: ['ALL_FUNCTIONS'] }))
const api = vi.hoisted(() => ({
  loans: vi.fn(),
  workingCapital: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  LoanProductsApi: class {
    retrieveAllLoanProducts = api.loans
  },
}))

vi.mock('../working-capital/workingCapitalProductsApi', () => ({
  listWorkingCapitalProducts: api.workingCapital,
}))

vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({
    can: (permission: string) =>
      permissions.granted.includes('ALL_FUNCTIONS') ||
      permissions.granted.includes(permission),
  }),
}))

vi.mock('../templates/config/productCards', async importOriginal => ({
  ...(await importOriginal<
    typeof import('../templates/config/productCards')
  >()),
  hasActiveTemplate: () => templates.active,
}))

import LoanProducts from '../LoanProducts'

const loanRows = [
  {
    id: 1,
    name: 'Personal loan',
    shortName: 'PL',
    closeDate: [2027, 12, 31],
    status: 'loanProduct.active',
  },
]
const workingCapitalRows = [
  {
    id: 2,
    name: 'WC demo full product',
    shortName: 'WCF',
    closeDate: '2027-06-30',
    status: 'loanProduct.active',
  },
]

const Location = () => {
  const { pathname, search } = useLocation()
  return <output data-testid="location">{pathname + search}</output>
}

const renderList = (url = '/products/loan-products') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/products/loan-products" element={<LoanProducts />} />
        <Route path="*" element={null} />
      </Routes>
      <Location />
    </MemoryRouter>
  )

const location = () => screen.getByTestId('location').textContent

const openCreateMenu = () => {
  renderList()
  fireEvent.keyDown(screen.getByRole('button', { name: 'Create' }), {
    key: 'Enter',
  })
}

const chooseProductType = async (name: string) => {
  fireEvent.pointerDown(screen.getByRole('combobox', { name: 'Product' }), {
    button: 0,
    pointerType: 'mouse',
  })
  fireEvent.click(await screen.findByRole('option', { name }))
}

/** A promise the test settles itself */
const deferred = <T,>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(r => (resolve = r))
  return { promise, resolve }
}

beforeAll(() => {
  if (!i18next.hasResourceBundle('en-US', 'products')) {
    i18next.addResourceBundle('en-US', 'products', productsLocale)
  }
})

beforeEach(() => {
  api.loans.mockResolvedValue({ data: loanRows })
  api.workingCapital.mockResolvedValue(workingCapitalRows)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  templates.active = false
  permissions.granted = ['ALL_FUNCTIONS']
})

describe('LoanProducts Create menu', () => {
  it('opens the classic form', () => {
    openCreateMenu()

    fireEvent.click(
      screen.getByRole('menuitem', { name: 'Create Loan Product (Classic)' })
    )

    expect(location()).toBe('/products/loan-products/create/classic')
  })

  it('opens the working capital form', () => {
    openCreateMenu()

    fireEvent.click(
      screen.getByRole('menuitem', { name: 'Create Working Capital Product' })
    )

    expect(location()).toBe(
      '/products/loan-products/create/classic?productType=working-capital'
    )
  })

  it('hides the templates while none can be opened', () => {
    openCreateMenu()

    // Classic and working capital
    expect(screen.getAllByRole('menuitem')).toHaveLength(2)
    expect(
      screen.queryByRole('menuitem', {
        name: 'Create Loan Product (Convenient)',
      })
    ).toBeNull()
  })

  it('offers the templates once one can be opened', () => {
    templates.active = true
    openCreateMenu()

    fireEvent.click(
      screen.getByRole('menuitem', { name: 'Create Loan Product (Convenient)' })
    )

    expect(location()).toBe('/products/loan-products/create')
  })

  it('is hidden from a user who may not create loan products', async () => {
    permissions.granted = ['READ_LOANPRODUCT']
    renderList()

    await screen.findByText('Personal loan')
    expect(screen.queryByRole('button', { name: 'Create' })).toBeNull()
  })
})

describe('LoanProducts product type', () => {
  it('lists loan products when the URL names no product type', async () => {
    renderList()

    expect(await screen.findByText('Personal loan')).toBeTruthy()
    expect(screen.getByRole('combobox', { name: 'Product' }).textContent).toBe(
      'Loan'
    )
    expect(api.workingCapital).not.toHaveBeenCalled()
  })

  it('lists working capital products for ?productType=working-capital', async () => {
    renderList('/products/loan-products?productType=working-capital')

    expect(await screen.findByText('WC demo full product')).toBeTruthy()
    expect(screen.getByRole('combobox', { name: 'Product' }).textContent).toBe(
      'Working Capital'
    )
    expect(api.loans).not.toHaveBeenCalled()
  })

  it('puts the selected product type in the URL', async () => {
    renderList()
    await screen.findByText('Personal loan')

    await chooseProductType('Working Capital')

    expect(location()).toBe(
      '/products/loan-products?productType=working-capital'
    )
    expect(await screen.findByText('WC demo full product')).toBeTruthy()
    expect(screen.queryByText('Personal loan')).toBeNull()

    await chooseProductType('Loan')

    expect(location()).toBe('/products/loan-products')
    expect(await screen.findByText('Personal loan')).toBeTruthy()
  })

  it('drops a late response for the product type no longer selected', async () => {
    const loans = deferred<{ data: typeof loanRows }>()
    api.loans.mockReturnValue(loans.promise)
    renderList()

    await chooseProductType('Working Capital')
    await screen.findByText('WC demo full product')

    await act(async () => loans.resolve({ data: loanRows }))

    expect(screen.getByText('WC demo full product')).toBeTruthy()
    expect(screen.queryByText('Personal loan')).toBeNull()
  })

  it('opens a working capital product with its product type', async () => {
    renderList('/products/loan-products?productType=working-capital')

    fireEvent.click(await screen.findByText('WC demo full product'))

    expect(location()).toBe(
      '/products/loan-products/2/general?productType=working-capital'
    )
  })

  it('opens a loan product without a product type', async () => {
    renderList()

    fireEvent.click(await screen.findByText('Personal loan'))

    expect(location()).toBe('/products/loan-products/1/general')
  })

  it('shows the close date Fineract sends as the expiry date', async () => {
    renderList()

    const row = (await screen.findByText('Personal loan')).closest('tr')!
    expect(within(row).getByText(formatDate([2027, 12, 31]))).toBeTruthy()
  })
})
