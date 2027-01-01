/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import commonLocale from '@/locales/en-US/common.json'
import savingsLocale from '@/locales/en-US/savings.json'

const { retrieveGroupAccountMock } = vi.hoisted(() => ({
  retrieveGroupAccountMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  CentersApi: class {
    retrieveGroupAccount = retrieveGroupAccountMock
  },
}))

import CenterSavingsAccountGuard from '../CenterSavingsAccountGuard'

const renderGuard = (initialEntry: string) =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route element={<CenterSavingsAccountGuard />}>
          <Route
            path="/centers/:groupId/savings-accounts/:accountId/general"
            element={<div>Savings General Page</div>}
          />
          <Route
            path="/centers/:groupId/savings-accounts/:accountId/actions/Deposit"
            element={<div>Deposit Action Page</div>}
          />
        </Route>
      </Routes>
    </MemoryRouter>
  )

describe('CenterSavingsAccountGuard', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'savings')) {
      i18next.addResourceBundle('en-US', 'savings', savingsLocale)
    }
    if (!i18next.hasResourceBundle('en-US', 'common')) {
      i18next.addResourceBundle('en-US', 'common', commonLocale)
    }
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('renders the view route when the account belongs to the center', async () => {
    retrieveGroupAccountMock.mockResolvedValue({
      data: { savingsAccounts: [{ id: 225 }] },
    })

    renderGuard('/centers/720/savings-accounts/225/general')

    expect(await screen.findByText('Savings General Page')).toBeTruthy()
    expect(retrieveGroupAccountMock).toHaveBeenCalledWith(720)
  })

  it('blocks action routes when the account does not belong to the center', async () => {
    retrieveGroupAccountMock.mockResolvedValue({
      data: { savingsAccounts: [{ id: 999 }] },
    })

    renderGuard('/centers/720/savings-accounts/225/actions/Deposit')

    expect(
      await screen.findByText(
        'This savings account does not belong to this center.'
      )
    ).toBeTruthy()
    expect(screen.queryByText('Deposit Action Page')).toBeNull()
  })

  it('shows a localized load error with retry instead of mismatch when the request fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    retrieveGroupAccountMock
      .mockRejectedValueOnce(new Error('network error'))
      .mockResolvedValueOnce({ data: { savingsAccounts: [{ id: 225 }] } })

    renderGuard('/centers/720/savings-accounts/225/actions/Deposit')

    expect(
      await screen.findByText(
        "Couldn't verify that this savings account belongs to this center. Please try again."
      )
    ).toBeTruthy()
    expect(
      screen.queryByText('This savings account does not belong to this center.')
    ).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('Deposit Action Page')).toBeTruthy()
    expect(retrieveGroupAccountMock).toHaveBeenCalledTimes(2)
    errorSpy.mockRestore()
  })
})
