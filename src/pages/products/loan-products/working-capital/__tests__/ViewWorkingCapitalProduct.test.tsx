/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { useEffect } from 'react'
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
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
import fullProduct from './fixtures/workingCapitalProductFull.json'

const permissions = vi.hoisted(() => ({ granted: ['ALL_FUNCTIONS'] }))
const api = vi.hoisted(() => ({ getProduct: vi.fn() }))
const datatables = vi.hoisted(() => ({
  apptables: [] as string[],
  loaded: true,
  mounts: [] as string[],
}))

vi.mock('../workingCapitalProductsApi', () => ({
  getWorkingCapitalProduct: api.getProduct,
}))

vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({
    can: (permission: string) =>
      permissions.granted.includes('ALL_FUNCTIONS') ||
      permissions.granted.includes(permission),
  }),
}))

vi.mock('@/components/datatables/useEntityDatatables', () => ({
  useEntityDatatablesState: (apptable: string) => {
    datatables.apptables.push(apptable)
    return datatables.loaded
      ? {
          loaded: true,
          datatables: [
            { name: 'wc_risk', label: 'Wc Risk' },
            { name: 'wc_notes', label: 'Wc Notes' },
          ],
        }
      : { loaded: false, datatables: [] }
  },
}))

vi.mock('@/components/datatables/EntityDatatableTab', () => {
  const DatatableTab = ({
    entityId,
    datatableName,
  }: {
    entityId: number
    datatableName: string
  }) => {
    // Counts mounts, to tell a remount from a re-render with new props
    useEffect(() => {
      datatables.mounts.push(`${entityId}:${datatableName}`)
    }, []) // eslint-disable-line react-hooks/exhaustive-deps
    return (
      <p>
        Data table {datatableName} of product {entityId}
      </p>
    )
  }
  return { default: DatatableTab }
})

vi.mock('../../ViewLoanProducts', () => ({
  default: () => <p>Loan product view</p>,
}))

import LoanProductViewRoute from '../../LoanProductViewRoute'

const Location = () => {
  const { pathname, search } = useLocation()
  return <output data-testid="location">{pathname + search}</output>
}

/** Moves to another URL without leaving the route, as Back or a link would */
const GoTo = ({ to }: { to: string }) => {
  const navigate = useNavigate()
  return <button onClick={() => navigate(to)}>Go to {to}</button>
}

const renderView = (url: string, goTo?: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      {goTo && <GoTo to={goTo} />}
      <Routes>
        <Route
          path="/products/loan-products/:id/general"
          element={<LoanProductViewRoute />}
        />
        <Route
          path="/products/loan-products/:id/datatables/:datatableName"
          element={<LoanProductViewRoute />}
        />
        <Route path="*" element={null} />
      </Routes>
      <Location />
    </MemoryRouter>
  )

const location = () => screen.getByTestId('location').textContent

const WC = '?productType=working-capital'

beforeAll(() => {
  if (!i18next.hasResourceBundle('en-US', 'products')) {
    i18next.addResourceBundle('en-US', 'products', productsLocale)
  }
})

beforeEach(() => {
  api.getProduct.mockResolvedValue(fullProduct)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  permissions.granted = ['ALL_FUNCTIONS']
  datatables.apptables = []
  datatables.loaded = true
  datatables.mounts = []
})

describe('LoanProductViewRoute', () => {
  it('opens the loan product view without a product type', () => {
    renderView('/products/loan-products/1/general')

    expect(screen.getByText('Loan product view')).toBeTruthy()
    expect(api.getProduct).not.toHaveBeenCalled()
  })

  it('opens the working capital view for ?productType=working-capital', async () => {
    renderView(`/products/loan-products/2/general${WC}`)

    expect(
      await screen.findByRole('heading', {
        name: 'Working Capital Product: WC demo full product',
      })
    ).toBeTruthy()
    expect(api.getProduct).toHaveBeenCalledWith(2, expect.any(AbortSignal))
    expect(screen.queryByText('Loan product view')).toBeNull()
  })

  it('sends a loan product data table URL to its General tab', () => {
    renderView('/products/loan-products/1/datatables/wc_risk')

    expect(location()).toBe('/products/loan-products/1/general')
    expect(screen.getByText('Loan product view')).toBeTruthy()
  })
})

describe('ViewWorkingCapitalProduct', () => {
  it('shows the summary on the General tab', async () => {
    renderView(`/products/loan-products/2/general${WC}`)

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Terms' })
    ).toBeTruthy()
    expect(datatables.apptables).toContain('m_wc_loan_product')
  })

  it('links the breadcrumb back to the working capital list', async () => {
    renderView(`/products/loan-products/2/general${WC}`)

    await screen.findByRole('heading', { level: 2, name: 'Terms' })

    fireEvent.click(screen.getByText('Loan Products'))

    expect(location()).toBe(`/products/loan-products${WC}`)
  })

  it('offers a tab per data table the user may read', async () => {
    permissions.granted = ['READ_wc_risk']
    renderView(`/products/loan-products/2/general${WC}`)
    await screen.findByRole('heading', { level: 2, name: 'Terms' })

    expect(screen.getByRole('button', { name: 'General' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Wc Notes' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Wc Risk' }))

    expect(location()).toBe(`/products/loan-products/2/datatables/wc_risk${WC}`)
    expect(screen.getByText('Data table wc_risk of product 2')).toBeTruthy()
    expect(
      screen.queryByRole('heading', { level: 2, name: 'Terms' })
    ).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'General' }))

    expect(location()).toBe(`/products/loan-products/2/general${WC}`)
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Terms' })
    ).toBeTruthy()
  })

  it('opens a fresh table when the product changes on the same table', async () => {
    const second = `/products/loan-products/1/datatables/wc_risk${WC}`
    renderView(`/products/loan-products/2/datatables/wc_risk${WC}`, second)
    await screen.findByText('Data table wc_risk of product 2')

    fireEvent.click(screen.getByRole('button', { name: `Go to ${second}` }))

    expect(
      await screen.findByText('Data table wc_risk of product 1')
    ).toBeTruthy()
    expect(datatables.mounts).toEqual(['2:wc_risk', '1:wc_risk'])
  })

  it('sends a table registered on another entity to the General tab', async () => {
    renderView(`/products/loan-products/2/datatables/client_risk${WC}`)

    expect(location()).toBe(`/products/loan-products/2/general${WC}`)
    expect(datatables.mounts).toEqual([])
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Terms' })
    ).toBeTruthy()
  })

  it('sends a table the user may not read to the General tab', () => {
    permissions.granted = ['READ_wc_risk']
    renderView(`/products/loan-products/2/datatables/wc_notes${WC}`)

    expect(location()).toBe(`/products/loan-products/2/general${WC}`)
    expect(datatables.mounts).toEqual([])
  })

  it('opens no table until the registered tables are known', () => {
    datatables.loaded = false
    renderView(`/products/loan-products/2/datatables/wc_risk${WC}`)

    expect(screen.getByText('Loading...')).toBeTruthy()
    expect(location()).toBe(`/products/loan-products/2/datatables/wc_risk${WC}`)
    expect(datatables.mounts).toEqual([])
  })

  it('says so when the product cannot be loaded', async () => {
    api.getProduct.mockRejectedValue(new Error('404'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    renderView(`/products/loan-products/99/general${WC}`)

    expect((await screen.findByRole('alert')).textContent).toBe(
      'The working capital product could not be loaded.'
    )
  })
})
