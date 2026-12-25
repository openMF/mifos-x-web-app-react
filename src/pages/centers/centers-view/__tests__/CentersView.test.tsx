/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes, useOutletContext } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import centersLocale from '@/locales/en-US/centers.json'
import commonLocale from '@/locales/en-US/common.json'

const { retrieveOne14Mock, delete10Mock } = vi.hoisted(() => ({
  retrieveOne14Mock: vi.fn(),
  delete10Mock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  CentersApi: class {
    retrieveOne14 = retrieveOne14Mock
    delete10 = delete10Mock
  },
}))

vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({ can: () => true, permissions: ['ALL_FUNCTIONS'] }),
}))

type MenuOpt = {
  label: string
  path?: string
  disabled?: boolean
  children?: MenuOpt[]
}

vi.mock('@/components/custom/navbar/Dropdown', () => ({
  default: ({ options }: { options: MenuOpt[] }) => (
    <ul data-testid="center-menu">
      {options
        .flatMap(o => o.children ?? [o])
        .map(o => (
          <li
            key={o.label}
            data-disabled={String(Boolean(o.disabled))}
            data-path={o.path ?? ''}
          >
            {o.label}
          </li>
        ))}
    </ul>
  ),
}))

import CentersView from '../CentersView'

function ContextInspector() {
  const ctx = useOutletContext<{ center?: { name?: string } } | undefined>()
  return <div data-testid="outlet-center">{ctx?.center?.name ?? 'none'}</div>
}

const renderView = () =>
  render(
    <MemoryRouter initialEntries={['/centers/10/general']}>
      <Routes>
        <Route path="/centers/:id" element={<CentersView />}>
          <Route path="general" element={<ContextInspector />} />
        </Route>
      </Routes>
    </MemoryRouter>
  )

describe('CentersView', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'centers')) {
      i18next.addResourceBundle('en-US', 'centers', centersLocale)
    }
    if (!i18next.hasResourceBundle('en-US', 'common')) {
      i18next.addResourceBundle('en-US', 'common', commonLocale)
    }
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('requests groupMembers and collectionMeetingCalendar and displays staff and meeting info', async () => {
    retrieveOne14Mock.mockResolvedValue({
      data: {
        id: 10,
        name: 'Alpha Center',
        accountNo: '000000010',
        officeName: 'Head Office',
        staffId: 7,
        staffName: 'Jane Officer',
        activationDate: [2026, 1, 15],
        status: {
          id: 300,
          code: 'groupingStatusType.active',
          description: 'Active',
        },
        collectionMeetingCalendar: {
          nextTenRecurringDates: [[2026, 12, 30]],
          frequency: { value: 'WEEKLY' },
          humanReadable: 'Every 2 weeks on Wednesday',
        },
      },
    })

    renderView()

    expect(await screen.findByText(/Jane Officer/)).toBeTruthy()
    expect(screen.getByText('Active', { selector: 'span' })).toBeTruthy()
    expect(retrieveOne14Mock).toHaveBeenCalledWith(10, undefined, {
      params: { associations: 'groupMembers,collectionMeetingCalendar' },
    })
    expect(screen.getByText(/30 December 2026|December 30, 2026/)).toBeTruthy()
    expect(screen.getByText(/Every 2 weeks on Wednesday/)).toBeTruthy()
    expect(screen.queryByText(/Missing in OpenAPI/)).toBeNull()
    expect(screen.getByTestId('outlet-center').textContent).toBe('Alpha Center')

    // Calendar exists and staff assigned -> Attendance shown (disabled until built), Attach Meeting hidden
    const attendanceItem = screen.getByText('Attendance')
    expect(attendanceItem.getAttribute('data-disabled')).toBe('true')
    expect(attendanceItem.getAttribute('data-path')).toBe('')
    expect(screen.queryByText('Attach Meeting')).toBeNull()
    expect(
      screen.getByText('Unassign Staff').getAttribute('data-disabled')
    ).toBe('true')
    expect(
      screen.getByText('Manage Groups').getAttribute('data-disabled')
    ).toBe('true')
  })

  it('falls back to Unassigned, N/A, and frequency.value when fields are missing', async () => {
    retrieveOne14Mock.mockResolvedValue({
      data: {
        id: 10,
        name: 'Beta Center',
        accountNo: '000000011',
        officeName: 'Branch A',
        status: {
          id: 300,
          code: 'groupingStatusType.active',
          description: 'Active',
        },
      },
    })

    renderView()

    expect(await screen.findByText('Staff:')).toBeTruthy()
    expect(screen.getAllByText('Unassigned')).toHaveLength(2)
    expect(screen.getByText('N/A')).toBeTruthy()
    expect(screen.queryByText(/Missing in OpenAPI/)).toBeNull()
    expect(screen.getByText('Attach Meeting').getAttribute('data-path')).toBe(
      'centers/10/actions/attach-meeting'
    )
    expect(screen.getByText('Assign Staff').getAttribute('data-path')).toBe(
      'centers/10/actions/assign-staff'
    )
    expect(screen.queryByText('Attendance')).toBeNull()
  })

  it('falls back to frequency.value when humanReadable is absent', async () => {
    retrieveOne14Mock.mockResolvedValue({
      data: {
        id: 10,
        name: 'Gamma Center',
        officeName: 'Branch B',
        status: {
          id: 300,
          code: 'groupingStatusType.active',
          description: 'Active',
        },
        collectionMeetingCalendar: {
          nextTenRecurringDates: [[2026, 12, 31]],
          frequency: { value: 'MONTHLY' },
        },
      },
    })

    renderView()

    expect(await screen.findByText(/MONTHLY/)).toBeTruthy()
  })
})
