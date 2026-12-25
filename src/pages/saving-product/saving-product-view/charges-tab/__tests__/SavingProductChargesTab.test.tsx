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

const { retrieveOneMock } = vi.hoisted(() => ({
  retrieveOneMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  SavingsAccountApi: class {
    retrieveOne25 = retrieveOneMock
  },
}))

import SavingProductChargesTab from '../SavingProductChargesTab'

const renderCharges = (disablePlaceholderActions: boolean) =>
  render(
    <MemoryRouter initialEntries={['/centers/10/savings-accounts/25/charges']}>
      <Routes>
        <Route
          path="/centers/:id/savings-accounts/:accountId/charges"
          element={
            <SavingProductChargesTab
              disablePlaceholderActions={disablePlaceholderActions}
            />
          }
        />
      </Routes>
    </MemoryRouter>
  )

describe('SavingProductChargesTab placeholder action gating', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('disables Edit and Delete for pending center accounts', async () => {
    retrieveOneMock.mockResolvedValue({
      data: {
        status: { value: 'Submitted and pending approval' },
        charges: [{ id: 1, name: 'Joining Fee', isActive: true, amount: 10 }],
      },
    })

    renderCharges(true)

    expect(
      (await screen.findByRole('button', { name: 'Edit' })).hasAttribute(
        'disabled'
      )
    ).toBe(true)
    expect(
      screen.getByRole('button', { name: 'Delete' }).hasAttribute('disabled')
    ).toBe(true)
  })

  it('disables Pay, Waive, and Inactivate for active center accounts', async () => {
    retrieveOneMock.mockResolvedValue({
      data: {
        status: { value: 'Active' },
        charges: [
          {
            id: 2,
            name: 'Monthly Fee',
            isActive: true,
            amountOutstanding: 5,
            recurring: true,
          },
        ],
      },
    })

    renderCharges(true)

    expect(
      (await screen.findByRole('button', { name: '$' })).hasAttribute(
        'disabled'
      )
    ).toBe(true)
    expect(
      screen.getByRole('button', { name: 'Flag' }).hasAttribute('disabled')
    ).toBe(true)
    expect(
      screen.getByRole('button', { name: 'Ban' }).hasAttribute('disabled')
    ).toBe(true)
  })

  it('keeps buttons enabled when disablePlaceholderActions is false', async () => {
    retrieveOneMock.mockResolvedValue({
      data: {
        status: { value: 'Submitted and pending approval' },
        charges: [{ id: 1, name: 'Joining Fee', isActive: true, amount: 10 }],
      },
    })

    renderCharges(false)

    expect(
      (await screen.findByRole('button', { name: 'Edit' })).hasAttribute(
        'disabled'
      )
    ).toBe(false)
    expect(
      screen.getByRole('button', { name: 'Delete' }).hasAttribute('disabled')
    ).toBe(false)
  })
})
