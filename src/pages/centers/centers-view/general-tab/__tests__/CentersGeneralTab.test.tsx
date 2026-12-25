/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import {
  MemoryRouter,
  Outlet,
  Route,
  Routes,
  useNavigate,
  type NavigateFunction,
} from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import centersLocale from '@/locales/en-US/centers.json'
import commonLocale from '@/locales/en-US/common.json'

const { runReportMock, retrieveGroupAccountMock, retrieveOne14Mock, canMock } =
  vi.hoisted(() => ({
    runReportMock: vi.fn(),
    retrieveGroupAccountMock: vi.fn(),
    retrieveOne14Mock: vi.fn(),
    canMock: vi.fn(() => true),
  }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  RunReportsApi: class {
    runReport = runReportMock
  },
  CentersApi: class {
    retrieveGroupAccount = retrieveGroupAccountMock
    retrieveOne14 = retrieveOne14Mock
  },
}))

vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({ can: canMock, permissions: [] }),
}))

import CentersGeneralTab from '../CentersGeneralTab'
import type { ExtendedCenterResponse } from '@/pages/centers/center-types'

const activeCenter: ExtendedCenterResponse = {
  id: 10,
  name: 'Alpha Center',
  status: {
    id: 300,
    code: 'groupingStatusType.active',
    description: 'Active',
  },
  groupMembers: [
    {
      id: 21,
      accountNo: 'G-001',
      name: 'Group One',
      officeName: 'Head Office',
      timeline: { submittedOnDate: [2026, 2, 1] },
      status: {
        id: 300,
        code: 'groupingStatusType.active',
        description: 'Active',
      },
    },
  ],
}

const renderTab = (center?: ExtendedCenterResponse) =>
  render(
    <MemoryRouter initialEntries={['/centers/10/general']}>
      <Routes>
        <Route
          path="/centers/:id"
          element={center ? <Outlet context={{ center }} /> : <Outlet />}
        >
          <Route path="general" element={<CentersGeneralTab />} />
          <Route
            path="savings-accounts/:accountId/transactions"
            element={<div>Savings Transactions Page</div>}
          />
          <Route
            path="savings-accounts/:accountId/actions/:action"
            element={<div>Savings Action Page</div>}
          />
        </Route>
      </Routes>
    </MemoryRouter>
  )

describe('CentersGeneralTab', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'centers')) {
      i18next.addResourceBundle('en-US', 'centers', centersLocale)
    }
    if (!i18next.hasResourceBundle('en-US', 'common')) {
      i18next.addResourceBundle('en-US', 'common', commonLocale)
    }
    vi.clearAllMocks()
    canMock.mockReturnValue(true)
    retrieveGroupAccountMock.mockResolvedValue({
      data: { savingsAccounts: [] },
    })
    retrieveOne14Mock.mockResolvedValue({ data: activeCenter })
  })

  afterEach(() => {
    cleanup()
  })

  it('parses a plain array GroupSummaryCounts response with lowercase PostgreSQL keys', async () => {
    runReportMock.mockResolvedValue({
      data: [
        {
          activeclients: 12,
          activegroupborrowers: 2,
          activegrouploans: 3,
          activeclientborrowers: 8,
          activeclientloans: 9,
          overdueclientloans: 1,
          overduegrouploans: 4,
        },
      ],
    })

    renderTab(activeCenter)

    expect(await screen.findByText(/Active Clients:\s*12/)).toBeTruthy()
    expect(screen.getByText(/Active Group Borrowers:\s*2/)).toBeTruthy()
    expect(screen.getByText(/Active Group Loans:\s*3/)).toBeTruthy()
    expect(screen.getByText(/Active Client Borrowers:\s*8/)).toBeTruthy()
    expect(screen.getByText(/Active Client Loans:\s*9/)).toBeTruthy()
    expect(screen.getByText(/Active Overdue Client Loans:\s*1/)).toBeTruthy()
    expect(screen.getByText(/Active Overdue Group Loans:\s*4/)).toBeTruthy()
    expect(retrieveOne14Mock).not.toHaveBeenCalled()
  })

  it('parses camelCase demo keys in GroupSummaryCounts', async () => {
    runReportMock.mockResolvedValue({
      data: [
        {
          activeClients: 5,
          activeGroupBorrowers: 1,
          activeGroupLoans: 2,
          activeClientBorrowers: 3,
          activeClientLoans: 4,
          overdueClientLoans: 0,
          overdueGroupLoans: 1,
        },
      ],
    })

    renderTab(activeCenter)

    expect(await screen.findByText(/Active Clients:\s*5/)).toBeTruthy()
    expect(screen.getByText(/Active Overdue Group Loans:\s*1/)).toBeTruthy()
  })

  it('shows the Center Closed banner only when the center status is Closed', async () => {
    runReportMock.mockResolvedValue({ data: [] })

    const closedCenter: ExtendedCenterResponse = {
      ...activeCenter,
      status: {
        id: 600,
        code: 'groupingStatusType.closed',
        description: 'Closed',
      },
    }

    renderTab(closedCenter)
    expect(await screen.findByText('Center Closed')).toBeTruthy()

    cleanup()
    renderTab(activeCenter)
    await screen.findByText('Summary Details')
    expect(screen.queryByText('Center Closed')).toBeNull()
  })

  it('renders Savings Account Overview with status actions, toggle, and navigation', async () => {
    runReportMock.mockResolvedValue({ data: [] })
    retrieveGroupAccountMock.mockResolvedValue({
      data: {
        savingsAccounts: [
          {
            id: 101,
            accountNo: '000000101',
            productName: 'Center Savings',
            accountBalance: 250.5,
            currency: { code: 'USD', decimalPlaces: 2 },
            status: { id: 300, value: 'Active', active: true },
          },
          {
            id: 102,
            accountNo: '000000102',
            productName: 'Pending Savings',
            accountBalance: 0,
            currency: { code: 'USD', decimalPlaces: 2 },
            status: {
              id: 100,
              value: 'Submitted and pending approval',
              submittedAndPendingApproval: true,
            },
          },
          {
            id: 103,
            accountNo: '000000103',
            productName: 'Approved Savings',
            accountBalance: 0,
            currency: { code: 'USD', decimalPlaces: 2 },
            status: { id: 200, value: 'Approved', approved: true },
          },
          {
            id: 104,
            accountNo: '000000104',
            productName: 'Closed Savings',
            accountBalance: 0,
            currency: { code: 'USD', decimalPlaces: 2 },
            status: { id: 600, value: 'Closed', closed: true },
          },
        ],
      },
    })

    renderTab(activeCenter)

    expect(await screen.findByText('000000101')).toBeTruthy()
    expect(screen.getByText('Center Savings')).toBeTruthy()
    expect(screen.getByText('000000102')).toBeTruthy()
    expect(screen.getByText('000000103')).toBeTruthy()
    expect(screen.queryByText('000000104')).toBeNull()

    expect(screen.getByRole('button', { name: 'Deposit' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Withdraw' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Approve' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Undo Approval' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Activate' })).toBeTruthy()

    // Toggle to closed accounts
    fireEvent.click(
      screen.getByRole('button', { name: 'View Closed Accounts' })
    )
    expect(screen.getByText('000000104')).toBeTruthy()
    expect(screen.queryByText('000000101')).toBeNull()

    // Switch back and click Deposit button (must navigate to action, not transactions)
    fireEvent.click(
      screen.getByRole('button', { name: 'View Non-Closed Accounts' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Deposit' }))
    expect(await screen.findByText('Savings Action Page')).toBeTruthy()
  })

  it('navigates to savings transactions on row click and hides actions without permission', async () => {
    runReportMock.mockResolvedValue({ data: [] })
    canMock.mockReturnValue(false)
    retrieveGroupAccountMock.mockResolvedValue({
      data: {
        savingsAccounts: [
          {
            id: 101,
            accountNo: '000000101',
            productName: 'Center Savings',
            accountBalance: 50,
            currency: { code: 'USD', decimalPlaces: 2 },
            status: { id: 300, value: 'Active', active: true },
          },
        ],
      },
    })

    renderTab(activeCenter)

    const accountCell = await screen.findByText('000000101')
    expect(screen.queryByRole('button', { name: 'Deposit' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Withdraw' })).toBeNull()

    fireEvent.click(accountCell)
    expect(await screen.findByText('Savings Transactions Page')).toBeTruthy()
  })

  it('supports wrapped { data: [...] } summary response and dynamic group status dot', async () => {
    runReportMock.mockResolvedValue({
      data: {
        data: [{ 'Active Clients': 7, 'Active Group Loans': 2 }],
      },
    })

    renderTab(activeCenter)

    expect(await screen.findByText(/Active Clients:\s*7/)).toBeTruthy()
    expect(screen.getByText(/Active Group Loans:\s*2/)).toBeTruthy()
    const groupDot = screen.getByTitle('Active')
    expect(groupDot.className).toContain('bg-green-500')
  })

  it('shows inline error alerts when summary or savings requests fail', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    runReportMock.mockRejectedValue(new Error('report error'))
    retrieveGroupAccountMock.mockRejectedValue(new Error('accounts error'))

    renderTab(activeCenter)

    expect(
      await screen.findByText('Failed to load summary details.')
    ).toBeTruthy()
    expect(screen.getByText('Failed to load savings accounts.')).toBeTruthy()
    expect(screen.queryByText('No savings accounts found.')).toBeNull()
    errorSpy.mockRestore()
  })

  it('supports keyboard Enter navigation on savings account rows', async () => {
    runReportMock.mockResolvedValue({ data: [] })
    retrieveGroupAccountMock.mockResolvedValue({
      data: {
        savingsAccounts: [
          {
            id: 101,
            accountNo: '000000101',
            productName: 'Center Savings',
            accountBalance: 50,
            currency: { code: 'USD', decimalPlaces: 2 },
            status: { id: 300, value: 'Active', active: true },
          },
        ],
      },
    })

    renderTab(activeCenter)

    const accountText = await screen.findByText('000000101')
    const row = accountText.closest('tr')!
    fireEvent.keyDown(row, { key: 'Enter' })
    expect(await screen.findByText('Savings Transactions Page')).toBeTruthy()
  })

  it('resets closed savings toggle when navigating to another center', async () => {
    runReportMock.mockResolvedValue({ data: [] })
    retrieveGroupAccountMock.mockResolvedValue({
      data: {
        savingsAccounts: [
          {
            id: 101,
            accountNo: '000000101',
            productName: 'Active Savings',
            accountBalance: 50,
            currency: { code: 'USD', decimalPlaces: 2 },
            status: { id: 300, value: 'Active', active: true },
          },
          {
            id: 104,
            accountNo: '000000104',
            productName: 'Closed Savings',
            accountBalance: 0,
            currency: { code: 'USD', decimalPlaces: 2 },
            status: { id: 600, value: 'Closed', closed: true },
          },
        ],
      },
    })

    let navigate: NavigateFunction = () => {}
    function NavHarness() {
      navigate = useNavigate()
      return <Outlet context={{ center: activeCenter }} />
    }

    render(
      <MemoryRouter initialEntries={['/centers/10/general']}>
        <Routes>
          <Route path="/centers/:id" element={<NavHarness />}>
            <Route path="general" element={<CentersGeneralTab />} />
          </Route>
        </Routes>
      </MemoryRouter>
    )

    fireEvent.click(
      await screen.findByRole('button', { name: 'View Closed Accounts' })
    )
    expect(screen.getByText('000000104')).toBeTruthy()

    await act(async () => {
      navigate('/centers/11/general')
    })

    expect(await screen.findByText('000000101')).toBeTruthy()
    expect(screen.queryByText('000000104')).toBeNull()
  })

  it('renders Summary Details and Groups while savings accounts are still loading', async () => {
    runReportMock.mockResolvedValue({
      data: [{ activeclients: 4 }],
    })
    let resolveAccounts: (val: {
      data: { savingsAccounts: unknown[] }
    }) => void = () => {}
    retrieveGroupAccountMock.mockReturnValue(
      new Promise(resolve => {
        resolveAccounts = resolve
      })
    )

    renderTab(activeCenter)

    expect(await screen.findByText(/Active Clients:\s*4/)).toBeTruthy()
    expect(screen.getByText('Group One')).toBeTruthy()
    expect(screen.getByText('Loading...')).toBeTruthy()

    await act(async () => {
      resolveAccounts({ data: { savingsAccounts: [] } })
    })
    expect(await screen.findByText('No savings accounts found.')).toBeTruthy()
  })
})
