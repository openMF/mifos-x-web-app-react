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
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import en from '@/locales/en-US/savings.json'

const { retrieveTransfer, retrieveAccount } = vi.hoisted(() => ({
  retrieveTransfer: vi.fn(),
  retrieveAccount: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  AccountTransfersApi: class {
    retrieveOne9 = retrieveTransfer
  },
  SavingsAccountApi: class {
    retrieveOne25 = retrieveAccount
  },
}))

// labels in English, as the app shows them
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'en-US' },
    t: (key: string) =>
      key
        .split('.')
        .reduce<unknown>(
          (node, part) => (node as Record<string, unknown> | undefined)?.[part],
          en
        ) ?? key,
  }),
}))

import SavingProductTransactionTab from '../../saving-product-view/transaction-tab/SavingProductTransactionTab'
import ViewAccountTransfer from '../ViewAccountTransfer'

const transfer = {
  id: 7,
  reversed: false,
  currency: { code: 'USD', displaySymbol: '$', decimalPlaces: 2 },
  transferAmount: 1250.5,
  transferDate: [2026, 12, 15],
  transferDescription: 'School fees',
  fromOffice: { id: 1, name: 'Head Office' },
  fromClient: { id: 12, displayName: 'Asha Rao' },
  fromAccountType: { id: 2, value: 'Savings Account' },
  fromAccount: { id: 34, accountNo: '000000034' },
  toOffice: { id: 2, name: 'Pune Branch' },
  toClient: { id: 56, displayName: 'Ravi Kumar' },
  toAccountType: { id: 2, value: 'Savings Account' },
  toAccount: { id: 78, accountNo: '000000078' },
}

const account = '/:owner/:groupId/savings-accounts/:accountId'

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={account} element={<Outlet />}>
          <Route
            path="transactions"
            element={<SavingProductTransactionTab />}
          />
        </Route>
        <Route
          path={`${account}/transfer-funds/account-transfers/:transferId`}
          element={<ViewAccountTransfer />}
        />
        <Route path="*" element={<p>404</p>} />
      </Routes>
    </MemoryRouter>
  )

const TRANSFER_PATH =
  '/clients/12/savings-accounts/34/transfer-funds/account-transfers/7'

const section = (title: string) =>
  within(screen.getByRole('heading', { name: title }).closest('section')!)

describe('ViewAccountTransfer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    retrieveTransfer.mockResolvedValue({ data: transfer })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('shows the transfer and both sides of it', async () => {
    renderAt(TRANSFER_PATH)

    const details = section(
      (await screen.findByRole('heading', { name: 'Transaction Details' }))
        .textContent!
    )
    expect(retrieveTransfer).toHaveBeenCalledWith(7)
    expect(details.getByText('$ 1,250.50 (USD)')).toBeTruthy()
    expect(details.getByText('December 15, 2026')).toBeTruthy()
    expect(details.getByText('School fees')).toBeTruthy()
    expect(screen.getByText('Active')).toBeTruthy()

    const from = section('Transferred From')
    expect(from.getByText('Head Office')).toBeTruthy()
    expect(from.getByText('Asha Rao')).toBeTruthy()
    expect(from.getByText('Savings Account')).toBeTruthy()
    expect(from.getByText('000000034')).toBeTruthy()

    const to = section('Transferred To')
    expect(to.getByText('Pune Branch')).toBeTruthy()
    expect(
      to.getByRole('link', { name: 'Ravi Kumar' }).getAttribute('href')
    ).toBe('/clients/56/general')
    expect(
      to.getByRole('link', { name: '000000078' }).getAttribute('href')
    ).toBe('/clients/56/savings-accounts/78/general')
  })

  it('names the open account in the breadcrumbs', async () => {
    renderAt(TRANSFER_PATH)
    await screen.findByText('School fees')
    const crumbs = within(screen.getByRole('navigation'))
    expect(crumbs.getByText('Asha Rao')).toBeTruthy()
    expect(crumbs.getByText('000000034')).toBeTruthy()
  })

  it('marks an undone transfer as reversed', async () => {
    retrieveTransfer.mockResolvedValue({
      data: { ...transfer, reversed: true },
    })
    renderAt(TRANSFER_PATH)
    expect(await screen.findByText('Reversed')).toBeTruthy()
    expect(screen.queryByText('Active')).toBeNull()
  })

  it('does not link a loan account, which has no page for a client', async () => {
    retrieveTransfer.mockResolvedValue({
      data: {
        ...transfer,
        toAccountType: { id: 1, value: 'Loan Account' },
        toAccount: { id: 78, accountNo: '000000078' },
      },
    })
    renderAt(TRANSFER_PATH)
    await screen.findByText('School fees')
    const to = section('Transferred To')
    expect(to.getByText('Loan Account')).toBeTruthy()
    expect(to.getByText('000000078')).toBeTruthy()
    expect(to.queryByRole('link', { name: '000000078' })).toBeNull()
  })

  it('shows a dash for details Fineract leaves out', async () => {
    retrieveTransfer.mockResolvedValue({ data: { id: 7 } })
    renderAt(TRANSFER_PATH)
    await screen.findByRole('heading', { name: 'Transferred To' })
    // amount, date, description, and four details on each side
    expect(screen.getAllByText('—')).toHaveLength(11)
  })

  it('says so when the transfer does not load, and loads it on retry', async () => {
    retrieveTransfer.mockRejectedValueOnce(new Error('500'))
    renderAt(TRANSFER_PATH)
    expect((await screen.findByRole('alert')).textContent).toContain(
      "Couldn't load the account transfer."
    )
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('School fees')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it.each(['clients', 'groups'])(
    'opens from View on a transfer row and goes back, under %s',
    async owner => {
      retrieveAccount.mockResolvedValue({
        data: {
          transactions: [{ id: 501, amount: 1250.5, transfer: { id: 7 } }],
        },
      })
      renderAt(`/${owner}/12/savings-accounts/34/transactions`)
      fireEvent.click(await screen.findByRole('button', { name: 'View' }))
      expect(await screen.findByText('School fees')).toBeTruthy()
      expect(retrieveTransfer).toHaveBeenCalledWith(7)

      fireEvent.click(
        screen.getByRole('button', { name: 'Back to Transactions' })
      )
      expect(await screen.findByText('501')).toBeTruthy()
    }
  )

  it('leaves View on other rows as it was', async () => {
    retrieveAccount.mockResolvedValue({
      data: { transactions: [{ id: 502, amount: 10 }] },
    })
    renderAt('/clients/12/savings-accounts/34/transactions')
    fireEvent.click(await screen.findByRole('button', { name: 'View' }))
    expect(await screen.findByText('404')).toBeTruthy()
    expect(retrieveTransfer).not.toHaveBeenCalled()
  })
})
