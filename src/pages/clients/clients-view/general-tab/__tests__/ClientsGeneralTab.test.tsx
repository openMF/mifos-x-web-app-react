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
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import clientsLocale from '@/locales/en-US/clients.json'

const { retrieveAssociatedAccountsMock } = vi.hoisted(() => ({
  retrieveAssociatedAccountsMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ClientApi: class {
    retrieveAssociatedAccounts = retrieveAssociatedAccountsMock
  },
  ClientChargesApi: class {
    retrieveAllClientCharges = async () => ({ data: { pageItems: [] } })
  },
  RunReportsApi: class {
    runReport = async () => ({ data: { data: [] } })
  },
}))

import ClientsGeneralTab from '../ClientsGeneralTab'

const renderTab = () =>
  render(
    <MemoryRouter initialEntries={['/clients/1/general']}>
      <Link to="/clients/2/general">Switch client</Link>
      <Routes>
        <Route path="/clients/:id/general" element={<ClientsGeneralTab />} />
        <Route
          path="/clients/1/recurring-deposits-accounts/42/general"
          element={<h1>Recurring deposit account</h1>}
        />
      </Routes>
    </MemoryRouter>
  )

describe('ClientsGeneralTab account tables', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'clients')) {
      i18next.addResourceBundle('en-US', 'clients', clientsLocale)
    }
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('shows the loan type value, falling back to the code', async () => {
    retrieveAssociatedAccountsMock.mockResolvedValue({
      data: {
        loanAccounts: [
          {
            id: 1,
            accountNo: '000000001',
            status: { active: true, code: 'loanStatusType.active' },
            loanType: { code: 'accountType.individual', value: 'Individual' },
          },
          {
            id: 2,
            accountNo: '000000002',
            status: { active: true, code: 'loanStatusType.active' },
            loanType: { code: 'accountType.jlg' },
          },
        ],
      },
    })

    renderTab()

    expect(await screen.findByText('Individual')).toBeTruthy()
    expect(screen.queryByText('accountType.individual')).toBeNull()
    expect(screen.getByText('accountType.jlg')).toBeTruthy()
  })

  it('opens a recurring deposit through its account-number link in a native row', async () => {
    retrieveAssociatedAccountsMock.mockResolvedValue({
      data: {
        savingsAccounts: [
          {
            id: 42,
            accountNo: '000000042',
            status: { active: true },
            depositType: { code: 'depositAccountType.recurringDeposit' },
          },
        ],
      },
    })

    renderTab()

    const row = await screen.findByRole('row', { name: /000000042/ })
    const accountNumber = within(row).getByRole('cell', { name: '000000042' })
    const link = within(accountNumber).getByRole('link', { name: '000000042' })
    expect(row.hasAttribute('tabindex')).toBe(false)
    expect(link.getAttribute('href')).toBe(
      '/clients/1/recurring-deposits-accounts/42/general'
    )

    fireEvent.click(link)
    expect(
      screen.getByRole('heading', { name: 'Recurring deposit account' })
    ).toBeTruthy()
  })

  it('hides the previous client’s recurring deposits while the next client loads', async () => {
    retrieveAssociatedAccountsMock
      .mockResolvedValueOnce({
        data: {
          savingsAccounts: [
            {
              id: 42,
              accountNo: '000000042',
              status: { active: true },
              depositType: { code: 'depositAccountType.recurringDeposit' },
            },
          ],
        },
      })
      .mockImplementationOnce(() => new Promise(() => {}))

    renderTab()
    expect(await screen.findByRole('link', { name: '000000042' })).toBeTruthy()

    fireEvent.click(screen.getByRole('link', { name: 'Switch client' }))

    expect(retrieveAssociatedAccountsMock).toHaveBeenLastCalledWith(2)
    expect(screen.queryByRole('link', { name: '000000042' })).toBeNull()
  })
})
