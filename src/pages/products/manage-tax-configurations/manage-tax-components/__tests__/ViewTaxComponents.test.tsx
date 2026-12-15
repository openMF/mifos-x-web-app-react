/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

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
      initialEntries={['/products/tax-configurations/tax-components/4']}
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
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('shows the debit and credit accounts', async () => {
    retrieveMock.mockResolvedValue({
      data: {
        id: 4,
        name: 'VAT',
        percentage: 12.5,
        startDate: [2026, 1, 5],
        debitAccountType: { id: 1, code: 'accountType.asset' },
        debitAccount: { id: 3, glCode: '1001', name: 'Cash' },
        creditAccountType: { id: 2, code: 'accountType.liability' },
        creditAccount: { id: 7, glCode: '2001', name: 'Tax Payable' },
      },
    })
    renderPage()
    expect(await screen.findByText('Debit Account Type')).toBeTruthy()
    expect(screen.getByText('accountType.asset')).toBeTruthy()
    expect(screen.getByText(/\(1001\)\s+Cash/)).toBeTruthy()
    expect(screen.getByText(/\(2001\)\s+Tax Payable/)).toBeTruthy()
    expect(screen.queryByText('Missing in OpenAPI')).toBeNull()
  })

  it('leaves out the debit rows when the component has no debit account', async () => {
    retrieveMock.mockResolvedValue({
      data: { id: 4, name: 'VAT', percentage: 5, startDate: [2026, 1, 5] },
    })
    renderPage()
    await screen.findByText('Tax Component Details')
    expect(screen.queryByText('Debit Account Type')).toBeNull()
    expect(screen.queryByText('Debit Account')).toBeNull()
  })
})
