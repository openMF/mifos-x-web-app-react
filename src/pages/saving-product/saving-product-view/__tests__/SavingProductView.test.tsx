/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import {
  Link,
  MemoryRouter,
  Route,
  Routes,
  useOutletContext,
} from 'react-router-dom'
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

describe('SavingsAccountView context for its tabs', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    localStorage.removeItem('mifosTenant')
  })

  const Tab = () => {
    const { account, reload } = useOutletContext<{
      account?: { accountNo?: string }
      reload: () => void
    }>()
    return (
      <>
        <p>{`tab account: ${account?.accountNo ?? 'none'}`}</p>
        <button onClick={reload}>Reload</button>
      </>
    )
  }

  const renderTab = () =>
    render(
      <MemoryRouter initialEntries={['/clients/7/savings-accounts/1/tab']}>
        <Link to="/clients/7/savings-accounts/2/tab">Other account</Link>
        <Routes>
          <Route
            path="/clients/:groupId/savings-accounts/:accountId"
            element={<SavingsAccountView />}
          >
            <Route path="tab" element={<Tab />} />
          </Route>
        </Routes>
      </MemoryRouter>
    )

  const loadFirst = async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    retrieveOneMock.mockResolvedValueOnce({
      data: { id: 1, accountNo: '0001', status: { active: true } },
    })
    retrieveOneMock.mockRejectedValueOnce(new Error('down'))
    renderTab()
    await screen.findByText('tab account: 0001')
  }

  it('never gives the previous account to the tab of another one', async () => {
    await loadFirst()
    fireEvent.click(screen.getByText('Other account'))
    expect(screen.getByText('tab account: none')).toBeTruthy()
    await vi.waitFor(() => expect(retrieveOneMock).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('tab account: none')).toBeTruthy()
  })

  it('says that the balances may be old when a reload fails', async () => {
    await loadFirst()
    fireEvent.click(screen.getByText('Reload'))
    expect((await screen.findByRole('alert')).textContent).toContain(
      en.transactions.accountOutOfDate
    )

    retrieveOneMock.mockResolvedValueOnce({
      data: { id: 1, accountNo: '0001', status: { active: true } },
    })
    fireEvent.click(screen.getByText(en.buttons.retry))
    await vi.waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  it('closes the tab after a sign in to another tenant', async () => {
    await loadFirst()
    localStorage.setItem('mifosTenant', 'tenant2')
    fireEvent(window, new Event('storage'))
    expect(screen.getByRole('alert').textContent).toBe(
      en.transactions.targetChanged
    )
    expect(screen.queryByText('tab account: 0001')).toBeNull()
  })
})
