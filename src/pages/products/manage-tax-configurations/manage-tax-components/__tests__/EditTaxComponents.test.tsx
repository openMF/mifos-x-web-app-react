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
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { retrieveMock, updateMock } = vi.hoisted(() => ({
  retrieveMock: vi.fn(),
  updateMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  TaxComponentsApi: class {
    retrieveTaxComponent = retrieveMock
    updateTaxCompoent = updateMock
  },
  DataTablesApi: class {},
}))
vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))

import EditTaxComponents from '../EditTaxComponenets'

const renderPage = () =>
  render(
    <MemoryRouter
      initialEntries={['/products/tax-configurations/tax-components/4/edit']}
    >
      <Routes>
        <Route
          path="/products/tax-configurations/tax-components/:id/edit"
          element={<EditTaxComponents />}
        />
        <Route
          path="/products/tax-configurations/tax-components/:id"
          element={<div>Tax component view</div>}
        />
      </Routes>
    </MemoryRouter>
  )

describe('EditTaxComponents', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    retrieveMock.mockResolvedValue({
      data: {
        id: 4,
        name: 'VAT',
        percentage: 12.5,
        // Fineract sends dates as [year, month, day]
        startDate: [2026, 1, 5],
        debitAccountType: { id: 1, code: 'accountType.asset' },
        debitAccount: { id: 3, glCode: '1001', name: 'Cash' },
        creditAccountType: { id: 2, code: 'accountType.liability' },
        creditAccount: { id: 7, glCode: '2001', name: 'Tax Payable' },
      },
    })
    updateMock.mockResolvedValue({ data: { resourceId: 4 } })
  })

  afterEach(() => {
    cleanup()
  })

  it('fills the form from a date sent as an array and shows both accounts', async () => {
    renderPage()
    const startDate = await screen.findByLabelText('Start Date*')
    expect(startDate).toHaveProperty('value', '2026-01-05')
    expect(screen.getByLabelText('Name*')).toHaveProperty('value', 'VAT')
    expect(screen.getByDisplayValue('(1001) Cash')).toBeTruthy()
    expect(screen.getByDisplayValue('(2001) Tax Payable')).toBeTruthy()
  })

  it('sends the start date in the declared format and opens the view page', async () => {
    renderPage()
    await screen.findByLabelText('Start Date*')
    fireEvent.change(screen.getByLabelText('Percentage*'), {
      target: { value: '15' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1))
    expect(updateMock).toHaveBeenCalledWith(4, {
      name: 'VAT',
      percentage: 15,
      startDate: '05 January 2026',
      locale: 'en',
      dateFormat: 'dd MMMM yyyy',
    })
    expect(await screen.findByText('Tax component view')).toBeTruthy()
  })

  it('blocks a percentage above 100', async () => {
    renderPage()
    await screen.findByLabelText('Start Date*')
    fireEvent.change(screen.getByLabelText('Percentage*'), {
      target: { value: '101' },
    })
    expect(screen.getByRole('button', { name: 'Submit' })).toHaveProperty(
      'disabled',
      true
    )
  })

  it('shows the message Fineract sent when the update fails', async () => {
    updateMock.mockRejectedValue({
      response: { data: { defaultUserMessage: 'Start date is in the past' } },
    })
    renderPage()
    await screen.findByLabelText('Start Date*')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Start date is in the past'
    )
    expect(screen.queryByText('Tax component view')).toBeNull()
  })
})
