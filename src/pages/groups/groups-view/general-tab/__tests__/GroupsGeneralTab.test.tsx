/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { act, cleanup, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import {
  MemoryRouter,
  Route,
  Routes,
  useNavigate,
  type NavigateFunction,
} from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import groupsLocale from '@/locales/en-US/groups.json'

const { retrieveGsimAccountsMock, retrieveglimAccountsMock, runReportMock } =
  vi.hoisted(() => ({
    retrieveGsimAccountsMock: vi.fn(),
    retrieveglimAccountsMock: vi.fn(),
    runReportMock: vi.fn(),
  }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  GroupsApi: class {
    retrieveAccounts = async () => ({ data: {} })
    retrieveGsimAccounts = retrieveGsimAccountsMock
    retrieveglimAccounts = retrieveglimAccountsMock
  },
  RunReportsApi: class {
    runReport = runReportMock
  },
}))

import GroupsGeneralTab from '../GroupsGeneralTab'

const gsim = (groupId: number) => [
  {
    gsimId: groupId,
    groupId,
    accountNumber: `GSIM-OF-GROUP-${groupId}`,
    parentBalance: 0,
    savingsStatus: 'ACTIVE',
    childGSIMAccounts: [{ productName: 'Saving usd' }],
  },
]

function RouteHarness({
  onNavigateReady,
}: {
  onNavigateReady: (nav: NavigateFunction) => void
}) {
  const navigate = useNavigate()
  onNavigateReady(navigate)
  return (
    <Routes>
      <Route path="/groups/:id/general" element={<GroupsGeneralTab />} />
    </Routes>
  )
}

describe('GroupsGeneralTab GSIM and GLIM tables', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'groups')) {
      i18next.addResourceBundle('en-US', 'groups', groupsLocale)
    }
    vi.clearAllMocks()
    retrieveglimAccountsMock.mockResolvedValue({ data: [] })
    runReportMock.mockResolvedValue({ data: [] })
  })

  afterEach(() => {
    cleanup()
  })

  it('ignores a late GSIM reply for the group the user left', async () => {
    let resolveFirstGroup: (value: { data: unknown }) => void = () => {}
    retrieveGsimAccountsMock.mockImplementation((groupId: number) =>
      groupId === 1
        ? new Promise(resolve => {
            resolveFirstGroup = resolve
          })
        : Promise.resolve({ data: gsim(2) })
    )

    let navigate: NavigateFunction = () => {}
    render(
      <MemoryRouter initialEntries={['/groups/1/general']}>
        <RouteHarness onNavigateReady={nav => (navigate = nav)} />
      </MemoryRouter>
    )

    await act(async () => {
      navigate('/groups/2/general')
    })
    expect(await screen.findByText('GSIM-OF-GROUP-2')).toBeTruthy()

    await act(async () => {
      resolveFirstGroup({ data: gsim(1) })
    })
    expect(screen.queryByText('GSIM-OF-GROUP-1')).toBeNull()
    expect(screen.getByText('GSIM-OF-GROUP-2')).toBeTruthy()
  })
})

describe('GroupsGeneralTab summary counts', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'groups')) {
      i18next.addResourceBundle('en-US', 'groups', groupsLocale)
    }
    vi.clearAllMocks()
    retrieveGsimAccountsMock.mockResolvedValue({ data: [] })
    retrieveglimAccountsMock.mockResolvedValue({ data: [] })
  })

  afterEach(() => {
    cleanup()
  })

  const renderTab = () =>
    render(
      <MemoryRouter initialEntries={['/groups/1/general']}>
        <Routes>
          <Route path="/groups/:id/general" element={<GroupsGeneralTab />} />
        </Routes>
      </MemoryRouter>
    )

  const expectCounts = async () => {
    expect(await screen.findByText('Active Clients: 5')).toBeTruthy()
    expect(screen.getByText('Active Group Borrowers: 1')).toBeTruthy()
    expect(screen.getByText('Active Group Loans: 2')).toBeTruthy()
    expect(screen.getByText('Active Client Borrowers: 4')).toBeTruthy()
    expect(screen.getByText('Active Client Loans: 6')).toBeTruthy()
    expect(screen.getByText('Active Overdue Client Loans: 3')).toBeTruthy()
    expect(screen.getByText('Active Overdue Group Loans: 7')).toBeTruthy()
  }

  it('shows the counts from a MySQL report with camel case columns', async () => {
    runReportMock.mockResolvedValue({
      data: [
        {
          activeClients: 5,
          activeGroupBorrowers: 1,
          activeGroupLoans: 2,
          activeClientBorrowers: 4,
          activeClientLoans: 6,
          overdueClientLoans: 3,
          overdueGroupLoans: 7,
        },
      ],
    })
    renderTab()
    await expectCounts()
  })

  it('shows the counts from a PostgreSQL report with lower case columns', async () => {
    runReportMock.mockResolvedValue({
      data: [
        {
          activeclients: 5,
          activegroupborrowers: 1,
          activegrouploans: 2,
          activeclientborrowers: 4,
          activeclientloans: 6,
          overdueclientloans: 3,
          overduegrouploans: 7,
        },
      ],
    })
    renderTab()
    await expectCounts()
  })

  it('shows 0 when the report sends no rows', async () => {
    runReportMock.mockResolvedValue({ data: [] })
    renderTab()
    await act(async () => {})
    expect(screen.getByText('Active Clients: 0')).toBeTruthy()
    expect(screen.getByText('Active Overdue Group Loans: 0')).toBeTruthy()
  })
})
