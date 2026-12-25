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

const { retrieveOneMock, retrieveCenterMock, retrieveCenterAccountsMock } =
  vi.hoisted(() => ({
    retrieveOneMock: vi.fn(),
    retrieveCenterMock: vi.fn(),
    retrieveCenterAccountsMock: vi.fn(),
  }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  SavingsAccountApi: class {
    retrieveOne25 = retrieveOneMock
  },
  CentersApi: class {
    retrieveOne14 = retrieveCenterMock
    retrieveGroupAccount = retrieveCenterAccountsMock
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

vi.mock('@/components/custom/breadcrumbs/AppBreadCrumbs', () => ({
  AppBreadCrumbs: ({
    items,
  }: {
    items: Array<{ label: string; href?: string }>
  }) => (
    <nav aria-label="breadcrumb">
      {items.map((item, idx) => (
        <span key={idx} data-href={item.href ?? ''}>
          {item.label}
        </span>
      ))}
    </nav>
  ),
}))

// lists every menu item with its link, so the test does not open the menu
type Option = {
  label: string
  path?: string
  disabled?: boolean
  children?: Option[]
}
vi.mock('@/components/custom/navbar/Dropdown', () => ({
  default: ({ options }: { options: Option[] }) => (
    <ul>
      {options
        .flatMap(o => o.children ?? [o])
        .map(o => (
          <li key={o.label} data-disabled={String(Boolean(o.disabled))}>
            {`${o.label} ${o.path ?? ''}`}
          </li>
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
        <Route
          path="/centers/:groupId/savings-accounts/:accountId"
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

  it('keeps the centers address, hides Transfer Funds, and disables Add Charge/Assign Staff', async () => {
    retrieveCenterMock.mockResolvedValue({
      data: { id: 720, name: 'Alpha Center' },
    })
    retrieveCenterAccountsMock.mockResolvedValue({
      data: { savingsAccounts: [{ id: 225 }] },
    })
    retrieveOneMock.mockResolvedValue({
      data: {
        id: 225,
        groupId: 999,
        groupName: 'Child Group',
        accountNo: '000000225',
        status: { active: true },
      },
    })
    renderView('centers')

    expect(
      await screen.findByText(
        'Deposit centers/720/savings-accounts/225/actions/Deposit'
      )
    ).toBeTruthy()
    expect(screen.queryByText(/^Transfer Funds/)).toBeNull()
    expect(screen.getByText(/^Add Charge/).getAttribute('data-disabled')).toBe(
      'true'
    )
    expect(
      screen.getByText(/^Assign Staff/).getAttribute('data-disabled')
    ).toBe('true')
    expect(retrieveCenterMock).toHaveBeenCalledWith(720)
    expect(retrieveCenterAccountsMock).toHaveBeenCalledWith(720)
    // Breadcrumb uses the resolved center name, never the account's groupName
    expect(await screen.findByText('Alpha Center')).toBeTruthy()
    expect(screen.getByText('Alpha Center').getAttribute('data-href')).toBe(
      '/centers/720/general'
    )
    expect(
      screen
        .getByLabelText('breadcrumb')
        .querySelector('[data-href="/centers/720/general"]')?.textContent
    ).toBe('Alpha Center')
  })

  it('falls back to generic Center breadcrumb label when center name is unavailable', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    retrieveCenterMock.mockRejectedValue(new Error('not found'))
    retrieveCenterAccountsMock.mockResolvedValue({
      data: { savingsAccounts: [{ id: 225 }] },
    })
    retrieveOneMock.mockResolvedValue({
      data: {
        id: 225,
        groupId: 999,
        groupName: 'Child Group',
        accountNo: '000000225',
        status: { active: true },
      },
    })
    renderView('centers')

    await screen.findByText(
      'Deposit centers/720/savings-accounts/225/actions/Deposit'
    )
    const ownerCrumb = screen
      .getByLabelText('breadcrumb')
      .querySelector('[data-href="/centers/720/general"]')
    expect(ownerCrumb?.textContent).not.toBe('Child Group')
    errorSpy.mockRestore()
  })

  it('blocks actions when a center deep link references an account owned by another entity', async () => {
    retrieveCenterMock.mockResolvedValue({
      data: { id: 720, name: 'Alpha Center' },
    })
    retrieveCenterAccountsMock.mockResolvedValue({
      data: { savingsAccounts: [{ id: 999 }] },
    })
    retrieveOneMock.mockResolvedValue({
      data: {
        id: 225,
        groupId: 999,
        groupName: 'Other Group',
        accountNo: '000000225',
        status: { active: true },
      },
    })
    renderView('centers')

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByText(/^Deposit /)).toBeNull()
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
