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

const { retrieveJournalEntriesMock } = vi.hoisted(() => ({
  retrieveJournalEntriesMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  JournalEntriesApi: class {
    retrieveJournalEntries = retrieveJournalEntriesMock
  },
}))

import ViewProvisioningJournalEntries from '../ViewProvisioningJournalEntries'

const renderView = () =>
  render(
    <MemoryRouter
      initialEntries={[
        '/accounting/provisioning-entries/journal-entries/view/7',
      ]}
    >
      <Routes>
        <Route
          path="/accounting/provisioning-entries/journal-entries/view/:id"
          element={<ViewProvisioningJournalEntries />}
        />
      </Routes>
    </MemoryRouter>
  )

describe('ViewProvisioningJournalEntries', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('loads the journal entries of the provisioning entry', async () => {
    retrieveJournalEntriesMock.mockResolvedValue({
      data: {
        totalFilteredRecords: 2,
        pageItems: [
          {
            id: 11,
            officeName: 'Head Office',
            transactionDate: [2026, 12, 1],
            transactionId: 'P7',
            glAccountType: { value: 'EXPENSE' },
            createdByUserName: 'mifos',
            glAccountCode: '5001',
            glAccountName: 'Provision Expense',
            entryType: { value: 'DEBIT' },
            amount: 150,
            currency: { code: 'USD', displaySymbol: '$' },
          },
          {
            id: 12,
            officeName: 'Head Office',
            transactionDate: '2026-12-01',
            transactionId: 'P7',
            glAccountType: { value: 'LIABILITY' },
            glAccountName: 'Provision Liability',
            entryType: { value: 'CREDIT' },
            amount: 150,
            currency: { code: 'USD' },
          },
        ],
      },
    })

    renderView()

    expect(await screen.findByText('Provision Expense')).toBeTruthy()
    expect(retrieveJournalEntriesMock).toHaveBeenCalledWith(
      undefined,
      undefined,
      7
    )
    expect(screen.getByText('$ 150')).toBeTruthy()
    expect(screen.getByText('USD 150')).toBeTruthy()
    expect(screen.getAllByText('2026-12-01')).toHaveLength(2)
  })

  it('shows the API error when loading fails', async () => {
    retrieveJournalEntriesMock.mockRejectedValue({
      response: { data: { defaultUserMessage: 'Entry not found' } },
    })

    renderView()

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Entry not found'
    )
    expect(screen.getByText('No journal entries found.')).toBeTruthy()
  })
})
