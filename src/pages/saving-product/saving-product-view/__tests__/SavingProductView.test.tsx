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

import en from '@/locales/en-US/savings.json'

const { retrieveOneMock } = vi.hoisted(() => ({
  retrieveOneMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  SavingsAccountApi: class {
    retrieveOne25 = retrieveOneMock
  },
}))

// menu labels in English, as the app shows them
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) =>
      key
        .split('.')
        .reduce<unknown>(
          (node, part) => (node as Record<string, unknown> | undefined)?.[part],
          en
        ) ?? key,
  }),
}))

// lists every menu item with its link, so the test does not open the menu
type Option = { label: string; path?: string; children?: Option[] }
vi.mock('@/components/custom/navbar/Dropdown', () => ({
  default: ({ options }: { options: Option[] }) => (
    <ul>
      {options
        .flatMap(o => o.children ?? [o])
        .map(o => (
          <li key={o.label}>{`${o.label} ${o.path ?? ''}`}</li>
        ))}
    </ul>
  ),
}))

import SavingsAccountView from '../SavingProductView'

const renderView = (owner = 'groups') =>
  render(
    <MemoryRouter initialEntries={[`/${owner}/720/savings-accounts/225`]}>
      <Routes>
        <Route
          path="/groups/:groupId/savings-accounts/:accountId"
          element={<SavingsAccountView />}
        />
        <Route
          path="/clients/:groupId/savings-accounts/:accountId"
          element={<SavingsAccountView />}
        />
      </Routes>
    </MemoryRouter>
  )

describe('SavingsAccountView menu', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('has Transfer Funds for an active account of a client', async () => {
    retrieveOneMock.mockResolvedValue({
      data: { id: 225, clientId: 720, status: { active: true } },
    })
    renderView()

    expect(
      await screen.findByText(
        'Transfer Funds groups/720/savings-accounts/225/actions/TransferFunds'
      )
    ).toBeTruthy()
  })

  it('keeps the clients address for Transfer Funds when opened from a client', async () => {
    retrieveOneMock.mockResolvedValue({
      data: { id: 225, clientId: 720, status: { active: true } },
    })
    renderView('clients')

    expect(
      await screen.findByText(
        'Transfer Funds clients/720/savings-accounts/225/actions/TransferFunds'
      )
    ).toBeTruthy()
  })

  it('has no Transfer Funds for an active account of a group', async () => {
    retrieveOneMock.mockResolvedValue({
      data: { id: 225, groupId: 720, status: { active: true } },
    })
    renderView()

    await screen.findByText(/^Deposit /)
    expect(screen.queryByText(/^Transfer Funds/)).toBeNull()
  })

  it('has no Transfer Funds before the account is active', async () => {
    retrieveOneMock.mockResolvedValue({
      data: { id: 225, clientId: 720, status: { approved: true } },
    })
    renderView()

    await screen.findByText(/^Activate /)
    expect(screen.queryByText(/^Transfer Funds/)).toBeNull()
  })
})
