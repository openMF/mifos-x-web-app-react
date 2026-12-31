/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { act, cleanup, render, screen } from '@testing-library/react'
import {
  createMemoryRouter,
  MemoryRouter,
  Route,
  RouterProvider,
  Routes,
} from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { retrieveAccountMock } = vi.hoisted(() => ({
  retrieveAccountMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ShareAccountApi: class {
    retrieveAccount = retrieveAccountMock
  },
}))

import SharesAccountGeneralTab from '../general-tab/SharesAccountGeneralTab'
import SharesAccountTransactionsTab from '../transactions-tab/SharesAccountTransactionsTab'
import SharesAccountChargesTab from '../charges-tab/SharesAccountChargesTab'
import SharesAccountDividendesTab from '../dividends-tab/SharesAccountDividendesTab'

const account = {
  id: 1,
  externalId: 'SH-EXT-7',
  currency: { name: 'US Dollar', code: 'USD' },
  summary: { totalApprovedShares: 25 },
  purchasedShares: [
    {
      id: 11,
      purchasedDate: [2024, 3, 5],
      type: { value: 'Purchase' },
      status: { value: 'Approved' },
      numberOfShares: 25,
      purchasedPrice: 10,
      amount: 250,
    },
  ],
  status: { value: 'Active' },
  charges: [
    {
      id: 3,
      name: 'Share admin fee',
      penalty: false,
      chargeTimeType: { value: 'Share Purchase' },
      chargeCalculationType: { value: 'Flat' },
      amount: 5,
      amountPaid: 0,
      amountWaived: 0,
      amountOutstanding: 5,
    },
  ],
  dividends: [
    {
      id: 9,
      postedDate: [2024, 6, 30],
      amount: 12.5,
      savingsTransactionId: 4821,
      status: { value: 'Posted' },
    },
  ],
}

const renderTab = (tab: string, element: React.ReactNode) =>
  render(
    <MemoryRouter initialEntries={[`/clients/1/shares-accounts/1/${tab}`]}>
      <Routes>
        <Route
          path={`/clients/:clientId/shares-accounts/:sharesAccountId/${tab}`}
          element={element}
        />
      </Routes>
    </MemoryRouter>
  )

describe('Shares account view tabs', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    retrieveAccountMock.mockResolvedValue({ data: account })
  })

  afterEach(() => {
    cleanup()
  })

  it('loads the account through the API client on the General tab', async () => {
    renderTab('general', <SharesAccountGeneralTab />)

    expect(await screen.findByText('SH-EXT-7')).toBeTruthy()
    expect(screen.getByText('US Dollar [USD]')).toBeTruthy()
    expect(retrieveAccountMock).toHaveBeenCalledWith(1, 'share', {
      params: { template: false },
    })
  })

  it('lists the purchased shares on the Transactions tab', async () => {
    renderTab('transactions', <SharesAccountTransactionsTab />)

    const cell = await screen.findByText('Purchase (Approved)')
    expect(cell.closest('tr')?.textContent).toContain('25')
    expect(retrieveAccountMock).toHaveBeenCalledWith(1, 'share', {
      params: { template: false },
    })
  })

  it('lists the account charges on the Charges tab', async () => {
    renderTab('charges', <SharesAccountChargesTab />)

    const cell = await screen.findByText('Share admin fee')
    expect(cell.closest('tr')?.textContent).toContain('Share Purchase')
    expect(retrieveAccountMock).toHaveBeenCalledWith(1, 'share', {
      params: { template: false },
    })
  })

  it('lists the dividends on the Dividends tab', async () => {
    renderTab('dividends', <SharesAccountDividendesTab />)

    const cell = await screen.findByText('4821')
    const row = cell.closest('tr')?.textContent
    expect(row).toContain('Posted')
    expect(row).toContain(new Date(2024, 5, 30).toLocaleDateString())
    expect(retrieveAccountMock).toHaveBeenCalledWith(1, 'share', {
      params: { template: false },
    })
  })

  const second = {
    ...account,
    externalId: 'SH-EXT-8',
    purchasedShares: [
      { ...account.purchasedShares[0], type: { value: 'Redeem' } },
    ],
    charges: [{ ...account.charges[0], name: 'Second account fee' }],
    dividends: [{ ...account.dividends[0], savingsTransactionId: 4822 }],
  }

  it.each([
    ['General', <SharesAccountGeneralTab />, 'SH-EXT-7', 'SH-EXT-8'],
    [
      'Transactions',
      <SharesAccountTransactionsTab />,
      'Purchase (Approved)',
      'Redeem (Approved)',
    ],
    [
      'Charges',
      <SharesAccountChargesTab />,
      'Share admin fee',
      'Second account fee',
    ],
    ['Dividends', <SharesAccountDividendesTab />, '4821', '4822'],
  ])(
    'ignores a late answer for the previous account on the %s tab',
    async (_tab, element, firstText, secondText) => {
      let answerFirst: (value: unknown) => void = () => {}
      retrieveAccountMock.mockImplementation((id: number) =>
        id === 1
          ? new Promise(resolve => {
              answerFirst = resolve
            })
          : Promise.resolve({ data: second })
      )
      const router = createMemoryRouter(
        [{ path: '/shares-accounts/:sharesAccountId', element }],
        { initialEntries: ['/shares-accounts/1'] }
      )
      render(<RouterProvider router={router} />)

      await act(() => router.navigate('/shares-accounts/2'))
      expect(await screen.findByText(secondText)).toBeTruthy()

      await act(async () => answerFirst({ data: account }))
      expect(screen.getByText(secondText)).toBeTruthy()
      expect(screen.queryByText(firstText)).toBeNull()
    }
  )

  it.each([
    ['General', <SharesAccountGeneralTab />, 'SH-EXT-7'],
    ['Transactions', <SharesAccountTransactionsTab />, 'Purchase (Approved)'],
    ['Charges', <SharesAccountChargesTab />, 'Share admin fee'],
    ['Dividends', <SharesAccountDividendesTab />, '4821'],
  ])(
    'shows loading while the next account loads on the %s tab',
    async (_tab, element, firstText) => {
      retrieveAccountMock.mockImplementation((id: number) =>
        id === 1 ? Promise.resolve({ data: account }) : new Promise(() => {})
      )
      const router = createMemoryRouter(
        [{ path: '/shares-accounts/:sharesAccountId', element }],
        { initialEntries: ['/shares-accounts/1'] }
      )
      render(<RouterProvider router={router} />)
      expect(await screen.findByText(firstText)).toBeTruthy()

      await act(() => router.navigate('/shares-accounts/2'))
      expect(screen.getByText('Loading…')).toBeTruthy()
      expect(screen.queryByText(firstText)).toBeNull()
    }
  )
})
