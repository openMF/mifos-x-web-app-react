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

const { templateMock, createMock } = vi.hoisted(() => ({
  templateMock: vi.fn(),
  createMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  ChargesApi: class {
    retrieveNewChargeDetails = templateMock
    createCharge = createMock
  },
  DataTablesApi: class {},
}))
vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))
vi.mock('@/components/custom/select/AppSelect', async () => ({
  default: (await import('./test-select')).MockAppSelect,
}))

import CreateCharges from '../CreateCharges'

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/products/charges/create']}>
      <Routes>
        <Route path="/products/charges/create" element={<CreateCharges />} />
        <Route path="/products/charges" element={<div>Charges list</div>} />
      </Routes>
    </MemoryRouter>
  )

const fillRequiredFields = async () => {
  await screen.findAllByRole('option', { name: 'Savings' })
  fireEvent.change(screen.getByLabelText('Charge Applies To*'), {
    target: { value: '2' },
  })
  await screen.findAllByRole('option', { name: 'VAT group' })
  fireEvent.change(screen.getByLabelText('Charge Name*'), {
    target: { value: 'Annual fee' },
  })
  fireEvent.change(screen.getByLabelText('Currency*'), {
    target: { value: 'USD' },
  })
  fireEvent.change(screen.getByLabelText('Charge Time Type*'), {
    target: { value: '1' },
  })
  fireEvent.change(screen.getByLabelText('Charge Calculation Type*'), {
    target: { value: '1' },
  })
  fireEvent.change(screen.getByLabelText('Amount*'), {
    target: { value: '10' },
  })
}

describe('CreateCharges', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    templateMock.mockResolvedValue({
      data: {
        chargeAppliesToOptions: [{ id: 2, value: 'Savings' }],
        currencyOptions: [{ code: 'USD', name: 'US Dollar' }],
        chargeTimeTypeOptions: [{ id: 1, value: 'Annual fee' }],
        chargeCalculationTypeOptions: [{ id: 1, value: 'Flat' }],
        taxGroupOptions: [
          { id: 5, name: 'VAT group' },
          { id: 6, name: 'Service tax' },
        ],
      },
    })
    createMock.mockResolvedValue({ data: { resourceId: 9 } })
  })

  afterEach(() => {
    cleanup()
  })

  it('sends the chosen tax group id', async () => {
    renderPage()
    await fillRequiredFields()
    fireEvent.change(screen.getByLabelText('Tax Group'), {
      target: { value: '5' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1))
    expect(createMock.mock.calls[0][0]).toMatchObject({
      name: 'Annual fee',
      taxGroupId: 5,
    })
    expect(await screen.findByText('Charges list')).toBeTruthy()
  })

  it('leaves taxGroupId out when no tax group is picked', async () => {
    renderPage()
    await fillRequiredFields()
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1))
    expect(createMock.mock.calls[0][0]).not.toHaveProperty('taxGroupId')
  })

  it('drops the tax group again after Clear tax group', async () => {
    renderPage()
    await fillRequiredFields()
    fireEvent.change(screen.getByLabelText('Tax Group'), {
      target: { value: '6' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Clear tax group' }))
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1))
    expect(createMock.mock.calls[0][0]).not.toHaveProperty('taxGroupId')
  })

  it('shows the message Fineract sent when the charge is rejected', async () => {
    createMock.mockRejectedValue({
      response: { data: { defaultUserMessage: 'Charge name already exists' } },
    })
    renderPage()
    await fillRequiredFields()
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Charge name already exists'
    )
    expect(screen.queryByText('Charges list')).toBeNull()
  })
})
