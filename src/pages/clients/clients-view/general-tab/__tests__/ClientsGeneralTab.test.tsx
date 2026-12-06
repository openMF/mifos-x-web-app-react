/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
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
      <Routes>
        <Route path="/clients/:id/general" element={<ClientsGeneralTab />} />
      </Routes>
    </MemoryRouter>
  )

describe('ClientsGeneralTab loan accounts', () => {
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
})
