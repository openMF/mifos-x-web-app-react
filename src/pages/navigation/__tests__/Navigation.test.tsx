/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>
type Config = { params?: Record<string, unknown> }

// Stands in for Fineract: it answers each request the way the server does, so
// a request for the wrong thing gives the wrong data here too.
const server = vi.hoisted(() => ({
  staff: {} as Record<number, Record<string, unknown>>,
  centersByStaff: {} as Record<number, unknown[]>,
  centers: {} as Record<number, Record<string, unknown>>,
  groups: {} as Record<number, Record<string, unknown>>,
  clients: {} as Record<number, Record<string, unknown>>,
  summary: {} as Record<string, unknown>,
  delayedClients: {} as Record<number, Promise<void>>,
}))

// groupMembers, clientMembers and collectionMeetingCalendar are only sent when
// they are asked for. "all" covers them for a group but not for a center.
const withAssociations = (
  row: Row,
  config: Config | undefined,
  all: boolean
) => {
  const asked = String(config?.params?.associations ?? '').split(',')
  const extras = ['groupMembers', 'clientMembers', 'collectionMeetingCalendar']
  return Object.fromEntries(
    Object.entries(row).filter(
      ([key]) =>
        !extras.includes(key) ||
        asked.includes(key) ||
        (all && asked.includes('all'))
    )
  )
}

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  OfficesApi: class {
    retrieveOffice = async () => ({
      data: { id: 1, name: 'Head Office', openingDate: [2009, 1, 1] },
    })
  },
  StaffApi: class {
    retrieveOne8 = async (id: number) => ({ data: server.staff[id] })
  },
  CentersApi: class {
    retrieveOne14 = async (id: number, _staff?: boolean, config?: Config) => ({
      data: withAssociations(server.centers[id], config, false),
    })
  },
  GroupsApi: class {
    retrieveOne15 = async (
      id: number,
      _staff?: boolean,
      _role?: number,
      config?: Config
    ) => ({ data: withAssociations(server.groups[id], config, true) })
  },
  ClientApi: class {
    // GET /clients, whose first argument is an office id
    retrieveAll21 = async () => ({
      data: { pageItems: [], totalFilteredRecords: 0 },
    })
    retrieveOne11 = async (id: number) => {
      await server.delayedClients[id]
      return { data: server.clients[id] }
    }
  },
}))

vi.mock('@/lib/axios', () => ({
  default: {
    get: async (url: string, config?: Config) => {
      if (url === '/v1/offices')
        return { data: [{ id: 1, name: 'Head Office' }] }
      if (url === '/v1/staff') return { data: Object.values(server.staff) }
      if (url.endsWith('/GroupNamesByStaff'))
        return {
          data: server.centersByStaff[Number(config?.params?.R_staffId)],
        }
      if (url.endsWith('/GroupSummaryCounts')) return { data: [server.summary] }
      const [, kind, id] = /^\/v1\/(centers|groups)\/(\d+)$/.exec(url) ?? []
      if (kind === 'centers')
        return { data: withAssociations(server.centers[+id], config, false) }
      if (kind === 'groups')
        return { data: withAssociations(server.groups[+id], config, true) }
      throw new Error(`Unexpected request: ${url}`)
    },
  },
}))

import CenterNavigation from '../center-navigation/CenterNavigation'
import ClientNavigation from '../client-navigation/ClientNavigation'
import GroupNavigation from '../group-navigation/GroupNavigation'
import Navigation from '../Navigation'
import StaffNavigation from '../staff-navigation/StaffNavigation'

const active = { id: 300, value: 'Active' }
const weekly = {
  humanReadable: 'Weekly on Tuesday',
  nextTenRecurringDates: [
    [2027, 1, 5],
    [2027, 1, 12],
  ],
}

const show = (panel: ReactElement) =>
  act(async () => {
    render(<MemoryRouter>{panel}</MemoryRouter>)
  })

/** The value next to a label in the details panel. */
const valueOf = async (label: string) =>
  (await screen.findByText(`${label}:`)).nextElementSibling?.textContent

const choose = async (box: string, option: string) => {
  const boxes = await screen.findAllByRole('combobox')
  const trigger = boxes.find(b => b.textContent === box)
  if (!trigger) throw new Error(`No dropdown shows "${box}"`)
  fireEvent.keyDown(trigger, { key: 'Enter' })
  const choice = await screen.findByRole('option', { name: option })
  await act(async () => {
    fireEvent.keyDown(choice, { key: 'Enter' })
  })
}

beforeEach(() => {
  server.staff = {
    1: {
      id: 1,
      displayName: 'Officer, Olivia',
      officeName: 'Head Office',
      isActive: true,
      isLoanOfficer: true,
      joiningDate: '2026-12-01',
    },
  }
  server.centersByStaff = { 1: [{ id: 1, name: 'North Center' }] }
  server.centers = {
    1: {
      id: 1,
      name: 'North Center',
      status: { ...active, code: 'groupingStatusType.active' },
      activationDate: [2026, 12, 1],
      groupMembers: [
        { id: 3, name: 'River Group' },
        { id: 4, name: 'Hill Group' },
      ],
      collectionMeetingCalendar: weekly,
    },
  }
  server.groups = {
    3: {
      id: 3,
      name: 'River Group',
      status: { ...active, code: 'clientStatusType.active' },
      activationDate: [2026, 12, 1],
      clientMembers: [
        { id: 1, displayName: 'Ana Alvarez' },
        { id: 4, displayName: 'Pia Pending' },
      ],
      collectionMeetingCalendar: weekly,
    },
  }
  server.clients = {
    1: {
      id: 1,
      displayName: 'Ana Alvarez',
      accountNo: '000000001',
      firstname: 'Ana',
      lastname: 'Alvarez',
      officeName: 'Head Office',
      status: { ...active, code: 'clientStatusType.active' },
      activationDate: [2026, 12, 1],
      dateOfBirth: [1990, 5, 17],
    },
    4: {
      id: 4,
      displayName: 'Pia Pending',
      accountNo: '000000004',
      status: { id: 100, code: 'clientStatusType.pending', value: 'Pending' },
    },
  }
  server.summary = { activeclients: 3, overduegrouploans: 7 }
  server.delayedClients = {}
})

afterEach(() => cleanup())

describe('client details', () => {
  it('shows the selected client', async () => {
    await show(<ClientNavigation clientId={1} />)

    expect(await screen.findByText('Ana Alvarez')).toBeTruthy()
    expect(screen.getByText('000000001')).toBeTruthy()
    expect(await valueOf('First Name')).toBe('Ana')
    expect(await valueOf('Associated Office')).toBe('Head Office')
  })

  it('writes the dates of the client as dates', async () => {
    await show(<ClientNavigation clientId={1} />)

    expect(await valueOf('Activation Date')).toBe('December 01, 2026')
    expect(await valueOf('Date of Birth')).toBe('May 17, 1990')
  })

  it.each([
    [1, 'Active', 'text-green-500'],
    [4, 'Pending', 'text-yellow-500'],
  ])('shows the status of client %i as %s', async (id, status, color) => {
    await show(<ClientNavigation clientId={id} />)

    const dot = (await screen.findByTitle(status)).closest('svg')
    expect(dot?.classList.contains(color)).toBe(true)
  })
})

describe('staff details', () => {
  it('opens for staff without a joining date', async () => {
    server.staff[1].joiningDate = undefined
    await show(<StaffNavigation staffId={1} numberOfCenters={1} />)

    expect(await valueOf('Joined On')).toBe('N/A')
  })

  it('counts the centers of the selected staff', async () => {
    server.centersByStaff = {
      1: [
        { id: 1, name: 'North Center' },
        { id: 2, name: 'South Center' },
      ],
    }
    await show(<Navigation />)
    await choose('Select Office', 'Head Office')
    await choose('Select Officer', 'Officer, Olivia')

    await waitFor(async () =>
      expect(await valueOf('Number of Centers')).toBe('2')
    )
  })
})

describe('center details', () => {
  it('opens for a center that is not activated yet', async () => {
    server.centers[1].activationDate = undefined
    await show(<CenterNavigation centerId={1} />)

    expect(await valueOf('Activation Date')).toBe('N/A')
  })

  it('counts the groups, not the overdue group loans', async () => {
    await show(<CenterNavigation centerId={1} />)

    expect(await valueOf('Number of Groups')).toBe('2')
    expect(await valueOf('Number of Overdue Group Loans')).toBe('7')
  })

  // PostgreSQL sends the column names of the report in lower case; other servers
  // send activeClients.
  it.each([{ activeclients: 3 }, { activeClients: 3 }])(
    'reads the summary counts from %o',
    async summary => {
      server.summary = summary
      await show(<CenterNavigation centerId={1} />)

      expect(await valueOf('Number of Active Clients')).toBe('3')
    }
  )

  it('shows the next meeting and how often it repeats', async () => {
    await show(<CenterNavigation centerId={1} />)

    expect(await valueOf('Next Meeting Date')).toBe('January 05, 2027')
    expect(await valueOf('Meeting Frequency')).toBe('Weekly on Tuesday')
  })

  it('leaves the meeting out when the center has none', async () => {
    server.centers[1].collectionMeetingCalendar = undefined
    await show(<CenterNavigation centerId={1} />)

    await screen.findByText('North Center')
    expect(screen.queryByText('Next Meeting Date:')).toBeNull()
    expect(screen.queryByText('Meeting Frequency:')).toBeNull()
  })
})

describe('group details', () => {
  it('counts the clients of the group', async () => {
    await show(<GroupNavigation groupId={3} />)

    expect(await valueOf('Number of Clients')).toBe('2')
  })

  // Fineract leaves clientMembers out when the group has no clients
  it('shows 0 for a group without clients', async () => {
    server.groups[3].clientMembers = undefined
    await show(<GroupNavigation groupId={3} />)

    expect(await valueOf('Number of Clients')).toBe('0')
  })

  it('shows the next meeting and how often it repeats', async () => {
    await show(<GroupNavigation groupId={3} />)

    expect(await valueOf('Next Meeting Date')).toBe('January 05, 2027')
    expect(await valueOf('Meeting Frequency')).toBe('Weekly on Tuesday')
  })
})

describe('changing the selection', () => {
  it('does not keep the details of the client selected before', async () => {
    await show(<Navigation />)
    await choose('Select Office', 'Head Office')
    await choose('Select Officer', 'Officer, Olivia')
    await choose('Select Center', 'North Center')
    await choose('Select Group', 'River Group')
    await choose('Select Client', 'Ana Alvarez')
    await screen.findByText('000000001')

    server.delayedClients[4] = new Promise(() => {})
    await choose('Ana Alvarez', 'Pia Pending')

    await waitFor(() => expect(screen.queryByText('000000001')).toBeNull())
  })
})
