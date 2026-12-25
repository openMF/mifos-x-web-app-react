/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { retrieveMock } = vi.hoisted(() => ({ retrieveMock: vi.fn() }))

vi.mock('@/fineract-api', () => ({
  TaxComponentsApi: class {
    retrieveTaxComponent = retrieveMock
  },
}))
vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))

import ViewTaxComponents from '../ViewTaxComponents'

const renderPage = () =>
  render(
    <MemoryRouter
      initialEntries={['/products/tax-configurations/tax-components/7']}
    >
      <Routes>
        <Route
          path="/products/tax-configurations/tax-components/:id"
          element={<ViewTaxComponents />}
        />
      </Routes>
    </MemoryRouter>
  )

describe('ViewTaxComponents', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('shows the debit and credit accounts with readable account types', async () => {
    retrieveMock.mockResolvedValue({
      data: {
        id: 7,
        name: 'VAT',
        percentage: 15,
        debitAccountType: {
          id: 1,
          code: 'accountType.asset',
          value: 'accountType.asset',
        },
        debitAccount: { id: 3, glCode: '0001', name: 'Tax Receivable' },
        creditAccountType: {
          id: 2,
          code: 'accountType.liability',
          value: 'accountType.liability',
        },
        creditAccount: { id: 4, glCode: '0005', name: 'Tax Payable' },
      },
    })
    renderPage()

    expect(await screen.findByText('Debit Account Type')).toBeTruthy()
    expect(screen.getByText('Asset')).toBeTruthy()
    expect(screen.getByText(/\(0001\)\s*Tax Receivable/)).toBeTruthy()
    expect(screen.getByText('Liability')).toBeTruthy()
    expect(screen.queryByText('Missing in OpenAPI')).toBeNull()
    expect(screen.queryByText(/accountType/i)).toBeNull()
  })

  it('hides the debit rows when the component has no debit account', async () => {
    retrieveMock.mockResolvedValue({
      data: { id: 7, name: 'VAT', percentage: 15 },
    })
    renderPage()

    expect(await screen.findByText('Tax Component Details')).toBeTruthy()
    expect(screen.queryByText('Debit Account Type')).toBeNull()
    expect(screen.queryByText('Debit Account')).toBeNull()
    expect(screen.queryByText('Missing in OpenAPI')).toBeNull()
  })
})
