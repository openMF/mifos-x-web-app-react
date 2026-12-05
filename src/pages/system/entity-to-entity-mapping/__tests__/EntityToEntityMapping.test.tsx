/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  retrieveAll7: vi.fn(),
  getEntityToEntityMappings: vi.fn(),
  createMap: vi.fn(),
  updateMap: vi.fn(),
  delete4: vi.fn(),
  retrieveOffices: vi.fn(),
  retrieveAllRoles: vi.fn(),
  retrieveAllLoanProducts: vi.fn(),
  retrieveAll34: vi.fn(),
  retrieveAllCharges: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  FineractEntityApi: class {
    retrieveAll7 = mocks.retrieveAll7
    getEntityToEntityMappings = mocks.getEntityToEntityMappings
    createMap = mocks.createMap
    updateMap = mocks.updateMap
    delete4 = mocks.delete4
  },
  OfficesApi: class {
    retrieveOffices = mocks.retrieveOffices
  },
  RolesApi: class {
    retrieveAllRoles = mocks.retrieveAllRoles
  },
  LoanProductsApi: class {
    retrieveAllLoanProducts = mocks.retrieveAllLoanProducts
  },
  SavingsProductApi: class {
    retrieveAll34 = mocks.retrieveAll34
  },
  ChargesApi: class {
    retrieveAllCharges = mocks.retrieveAllCharges
  },
}))

import EntityToEntityMapping from '../EntityToEntityMapping'

const renderPage = () =>
  render(
    <MemoryRouter>
      <EntityToEntityMapping />
    </MemoryRouter>
  )

const openOfficeLoanProducts = async () => {
  renderPage()
  fireEvent.click(
    await screen.findByRole('button', { name: 'Offices --> Loan Products' })
  )
  await screen.findByRole('option', { name: 'Head Office' })
}

describe('EntityToEntityMapping', () => {
  beforeEach(() => {
    mocks.retrieveAll7.mockResolvedValue({
      data: [
        { id: 1, mappingTypes: 'office_access_to_loan_products' },
        { id: 4, mappingTypes: 'role_access_to_loan_products' },
      ],
    })
    mocks.retrieveOffices.mockResolvedValue({
      data: [{ id: 1, name: 'Head Office' }],
    })
    mocks.retrieveAllLoanProducts.mockResolvedValue({
      data: [{ id: 3, name: 'Home Loan' }],
    })
    mocks.getEntityToEntityMappings.mockResolvedValue({
      data: [
        {
          mapId: 9,
          fromId: 1,
          toId: 3,
          fromEntity: 'Head Office',
          toEntity: 'Home Loan',
          startDate: [2026, 1, 15],
        },
      ],
    })
    mocks.createMap.mockResolvedValue({ data: { resourceId: 10 } })
    mocks.updateMap.mockResolvedValue({ data: { resourceId: 9 } })
    mocks.retrieveAllRoles.mockResolvedValue({
      data: [{ id: 2, name: 'Teller' }],
    })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('lists the mapping types Fineract returns', async () => {
    renderPage()

    expect(
      await screen.findByRole('button', { name: 'Roles --> Loan Products' })
    ).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Offices --> Charges/Fees' })
    ).toBeNull()
    expect(mocks.retrieveAll7).toHaveBeenCalled()
  })

  it('loads the mappings for the chosen type and filters', async () => {
    await openOfficeLoanProducts()

    fireEvent.change(screen.getByLabelText('Office'), {
      target: { value: '1' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(await screen.findByRole('cell', { name: 'Home Loan' })).toBeTruthy()
    expect(mocks.getEntityToEntityMappings).toHaveBeenCalledWith(1, 1, 0)
  })

  it('adds a mapping with the fields Fineract expects', async () => {
    await openOfficeLoanProducts()
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Add' }))

    const dialog = await screen.findByRole('dialog')
    fireEvent.change(dialog.querySelector('#mapping-from')!, {
      target: { value: '1' },
    })
    fireEvent.change(dialog.querySelector('#mapping-to')!, {
      target: { value: '3' },
    })
    fireEvent.change(dialog.querySelector('#mapping-start')!, {
      target: { value: '2026-02-01' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await vi.waitFor(() => expect(mocks.createMap).toHaveBeenCalled())
    const [relId, body] = mocks.createMap.mock.calls[0]
    expect(relId).toBe(1)
    expect(JSON.parse(body)).toEqual({
      fromId: 1,
      toId: 3,
      startDate: '2026-02-01',
      dateFormat: 'yyyy-MM-dd',
      locale: 'en',
    })
    await vi.waitFor(() =>
      expect(mocks.getEntityToEntityMappings).toHaveBeenCalledTimes(2)
    )
  })

  it('ignores entity lists from a mapping type that is no longer selected', async () => {
    let resolveOffices!: (value: unknown) => void
    mocks.retrieveOffices.mockReturnValue(
      new Promise(resolve => {
        resolveOffices = resolve
      })
    )
    renderPage()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Offices --> Loan Products' })
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Roles --> Loan Products' })
    )
    await screen.findByRole('option', { name: 'Teller' })

    resolveOffices({ data: [{ id: 1, name: 'Head Office' }] })
    await new Promise(resolve => setTimeout(resolve, 0))

    expect(screen.queryByRole('option', { name: 'Head Office' })).toBeNull()
    expect(screen.getByRole('option', { name: 'Teller' })).toBeTruthy()
  })

  it('sends null for an end date cleared on edit', async () => {
    mocks.getEntityToEntityMappings.mockResolvedValue({
      data: [
        {
          mapId: 9,
          fromId: 1,
          toId: 3,
          fromEntity: 'Head Office',
          toEntity: 'Home Loan',
          startDate: [2026, 1, 15],
          endDate: [2026, 12, 31],
        },
      ],
    })
    await openOfficeLoanProducts()
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    fireEvent.click(
      await screen.findByRole('button', { name: 'Edit mapping 9' })
    )

    const dialog = await screen.findByRole('dialog')
    fireEvent.change(dialog.querySelector('#mapping-end')!, {
      target: { value: '' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await vi.waitFor(() => expect(mocks.updateMap).toHaveBeenCalled())
    const [mapId, body] = mocks.updateMap.mock.calls[0]
    expect(mapId).toBe(9)
    expect(JSON.parse(body)).toMatchObject({
      startDate: '2026-01-15',
      endDate: null,
    })
  })

  it('shows a save error inside the form', async () => {
    mocks.createMap.mockRejectedValue(new Error('400'))
    await openOfficeLoanProducts()
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Add' }))

    const dialog = await screen.findByRole('dialog')
    fireEvent.change(dialog.querySelector('#mapping-from')!, {
      target: { value: '1' },
    })
    fireEvent.change(dialog.querySelector('#mapping-to')!, {
      target: { value: '3' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await vi.waitFor(() =>
      expect(dialog.textContent).toContain('Could not save the mapping.')
    )
  })
})
