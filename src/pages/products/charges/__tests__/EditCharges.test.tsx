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
  ChargesApi: class {
    retrieveCharge = retrieveMock
    updateCharge = updateMock
  },
}))
vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))
vi.mock('@/components/custom/select/AppSelect', async () => ({
  default: (await import('./test-select')).MockAppSelect,
}))

import EditCharges from '../EditCharges'

const taxGroupOptions = [
  { id: 5, name: 'VAT group' },
  { id: 6, name: 'Service tax' },
]

const chargeResponse = (taxGroup?: { id: number; name: string }) => ({
  data: {
    id: 3,
    name: 'Annual fee',
    amount: 10,
    active: true,
    penalty: false,
    currency: { code: 'USD', name: 'US Dollar' },
    chargeAppliesTo: { id: 2 },
    chargeTimeType: { id: 1 },
    chargeCalculationType: { id: 1 },
    taxGroup,
    taxGroupOptions,
    currencyOptions: [{ code: 'USD', name: 'US Dollar' }],
    chargeAppliesToOptions: [{ id: 2, value: 'Savings' }],
    loanChargeTimeTypeOptions: [{ id: 1, value: 'Annual fee' }],
    chargeCalculationTypeOptions: [{ id: 1, value: 'Flat' }],
  },
})

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/products/charges/3/edit']}>
      <Routes>
        <Route path="/products/charges/:id/edit" element={<EditCharges />} />
        <Route path="/products/charges" element={<div>Charges list</div>} />
      </Routes>
    </MemoryRouter>
  )

describe('EditCharges tax group', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(window, 'alert').mockImplementation(() => {})
    updateMock.mockResolvedValue({ data: { resourceId: 3 } })
  })

  afterEach(() => {
    cleanup()
  })

  it('selects the tax group the charge already has', async () => {
    retrieveMock.mockResolvedValue(
      chargeResponse({ id: 6, name: 'Service tax' })
    )
    renderPage()
    await screen.findAllByRole('option', { name: 'Service tax' })
    await waitFor(() =>
      expect(screen.getByLabelText('Tax Group')).toHaveProperty('value', '6')
    )
  })

  it('does not send taxGroupId when it was not changed', async () => {
    retrieveMock.mockResolvedValue(
      chargeResponse({ id: 6, name: 'Service tax' })
    )
    renderPage()
    await waitFor(() =>
      expect(screen.getByLabelText('Tax Group')).toHaveProperty('value', '6')
    )
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1))
    expect(updateMock.mock.calls[0][1]).not.toHaveProperty('taxGroupId')
  })

  it('sends the new tax group id when it is changed', async () => {
    retrieveMock.mockResolvedValue(
      chargeResponse({ id: 6, name: 'Service tax' })
    )
    renderPage()
    await waitFor(() =>
      expect(screen.getByLabelText('Tax Group')).toHaveProperty('value', '6')
    )
    fireEvent.change(screen.getByLabelText('Tax Group'), {
      target: { value: '5' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1))
    expect(updateMock.mock.calls[0][1]).toMatchObject({ taxGroupId: 5 })
  })

  it('sends null to remove the tax group', async () => {
    retrieveMock.mockResolvedValue(
      chargeResponse({ id: 6, name: 'Service tax' })
    )
    renderPage()
    await waitFor(() =>
      expect(screen.getByLabelText('Tax Group')).toHaveProperty('value', '6')
    )
    fireEvent.click(screen.getByRole('button', { name: 'Clear tax group' }))
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1))
    expect(updateMock.mock.calls[0][1]).toHaveProperty('taxGroupId', null)
  })

  it('sends a tax group chosen for a charge that had none', async () => {
    retrieveMock.mockResolvedValue(chargeResponse())
    renderPage()
    await screen.findAllByRole('option', { name: 'VAT group' })
    fireEvent.change(screen.getByLabelText('Tax Group'), {
      target: { value: '5' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1))
    expect(updateMock.mock.calls[0][1]).toMatchObject({ taxGroupId: 5 })
  })
})
