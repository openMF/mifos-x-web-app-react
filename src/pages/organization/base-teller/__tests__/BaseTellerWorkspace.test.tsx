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
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18next from 'i18next'
import { initReactI18next, I18nextProvider } from 'react-i18next'
import organizationEn from '@/locales/en-US/organization.json'
import commonEn from '@/locales/en-US/common.json'

const apiMocks = vi.hoisted(() => ({
  resolveAssignments: vi.fn(),
  loadHoldings: vi.fn(),
  loadRegisters: vi.fn(),
  loadHistory: vi.fn(),
}))

const dateMocks = vi.hoisted(() => ({
  currentBusinessDate: vi.fn(),
}))

vi.mock('../baseTellerApi', () => apiMocks)
vi.mock('@/lib/business-date', () => ({
  currentBusinessDate: dateMocks.currentBusinessDate,
}))
vi.mock('@/lib/user-details', () => ({
  getStoredUserDetails: vi.fn(() => ({
    userId: 1,
    officeId: 1,
    staffId: 7,
    permissions: ['ALL_FUNCTIONS'],
  })),
}))

import BaseTellerWorkspace from '../BaseTellerWorkspace'

const testI18n = i18next.createInstance()
void testI18n.use(initReactI18next).init({
  lng: 'en-US',
  resources: {
    'en-US': {
      organization: organizationEn,
      common: commonEn,
    },
  },
  interpolation: { escapeValue: false },
})

const renderWorkspace = () =>
  render(
    <I18nextProvider i18n={testI18n}>
      <MemoryRouter>
        <BaseTellerWorkspace />
      </MemoryRouter>
    </I18nextProvider>
  )

describe('BaseTellerWorkspace', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    dateMocks.currentBusinessDate.mockResolvedValue('2026-12-31')
  })

  afterEach(() => cleanup())

  it('shows the no-staff banner when user has no linked staff member', async () => {
    apiMocks.resolveAssignments.mockResolvedValue({
      kind: 'none',
      reason: 'no-staff',
    })
    renderWorkspace()
    expect(
      await screen.findByText('Your user is not linked to a staff member')
    ).toBeTruthy()
    expect(screen.getByText('Most used')).toBeTruthy()
    expect(screen.getByText('MXWAR-147')).toBeTruthy()
    // No unmigrated operation should render as a live 404 link.
    expect(screen.queryByRole('link', { name: /Foreign Currency/i })).toBeNull()
  })

  it('shows retry on assignment failure and renders resolved session data', async () => {
    apiMocks.resolveAssignments
      .mockResolvedValueOnce({ kind: 'error', reason: 'unavailable' })
      .mockResolvedValueOnce({
        kind: 'resolved',
        assignments: [
          {
            cashierId: 10,
            tellerId: 2,
            tellerName: 'Window 1',
            cashierName: 'Alice',
            officeName: 'Head Office',
          },
        ],
      })
    apiMocks.loadHoldings.mockResolvedValue({
      status: 'ready',
      data: [
        {
          cashierId: 10,
          businessDate: '2026-12-31',
          currencyCode: 'USD',
          openingFunds: '100.00',
          inflows: '50.00',
          outflows: '20.00',
          settlementsAndDeposits: '0.00',
          currentBalance: '130.00',
        },
      ],
    })
    apiMocks.loadRegisters.mockResolvedValue({
      status: 'ready',
      data: {
        registers: [{ currencyCode: 'USD', state: 'open', closingId: null }],
        outcomes: [],
      },
    })
    apiMocks.loadHistory.mockResolvedValue({
      status: 'ready',
      data: { items: [], totalFilteredRecords: 0, offset: 0, limit: 500 },
    })

    renderWorkspace()

    expect(
      await screen.findByText('Session information is unavailable')
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    await waitFor(() => {
      expect(screen.getByText('Window 1')).toBeTruthy()
    })
    expect(screen.getByText('Open')).toBeTruthy()
    expect(
      screen.getByText('Cash on hand matches the expected cash')
    ).toBeTruthy()
  })

  it('shows unavailable error state instead of falling back when business date fails', async () => {
    dateMocks.currentBusinessDate.mockRejectedValueOnce(new Error('network'))
    renderWorkspace()
    expect(
      await screen.findByText('Session information is unavailable')
    ).toBeTruthy()
    expect(apiMocks.resolveAssignments).not.toHaveBeenCalled()
  })

  it('filters operations via search box and shows empty state', async () => {
    apiMocks.resolveAssignments.mockResolvedValue({
      kind: 'none',
      reason: 'no-assignment',
    })
    renderWorkspace()
    await screen.findByText('No teller window assigned')

    const searchbox = screen.getByRole('searchbox', {
      name: 'Search operations',
    })
    fireEvent.change(searchbox, { target: { value: 'currency' } })
    expect(screen.getByText('Foreign Currency')).toBeTruthy()

    fireEvent.change(searchbox, { target: { value: 'zzzz-no-match' } })
    expect(
      screen.getByText('No operations match “zzzz-no-match”.')
    ).toBeTruthy()
  })
})
