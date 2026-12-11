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

const { retrieveGsimAccountsMock, retrieveglimAccountsMock } = vi.hoisted(
  () => ({
    retrieveGsimAccountsMock: vi.fn(),
    retrieveglimAccountsMock: vi.fn(),
  })
)

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  GroupsApi: class {
    retrieveAccounts = async () => ({ data: {} })
    retrieveGsimAccounts = retrieveGsimAccountsMock
    retrieveglimAccounts = retrieveglimAccountsMock
  },
  RunReportsApi: class {
    runReport = async () => ({ data: { data: [] } })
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
