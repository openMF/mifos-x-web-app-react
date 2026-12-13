/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import centersLocale from '@/locales/en-US/centers.json'
import {
  filterOptionsByPermission,
  type DropdownOption,
} from '@/components/custom/navbar/dropdown-options'

const { retrieveOne14Mock, permissionsState } = vi.hoisted(() => ({
  retrieveOne14Mock: vi.fn(),
  permissionsState: {
    allowed: new Set<string>(),
  },
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  CentersApi: class {
    retrieveOne14 = retrieveOne14Mock
  },
}))

vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({
    can: (perm?: string) => !perm || permissionsState.allowed.has(perm),
    permissions: Array.from(permissionsState.allowed),
  }),
}))

vi.mock('@/components/custom/navbar/Dropdown', () => ({
  default: ({ options }: { options: DropdownOption[] }) => {
    const can = (perm?: string) => !perm || permissionsState.allowed.has(perm)
    const visible = filterOptionsByPermission(options, can)
    const renderOpts = (items: DropdownOption[]) =>
      items.map((opt, idx) => (
        <div key={`${opt.label}-${idx}`}>
          <span>{opt.label}</span>
          {opt.children ? renderOpts(opt.children) : null}
        </div>
      ))
    return <div data-testid="center-actions-menu">{renderOpts(visible)}</div>
  },
}))

import CentersView from '../CentersView'

function RouteHarness() {
  const location = useLocation()
  return (
    <>
      <div data-testid="location-full">
        {location.pathname + location.search}
      </div>
      <Routes>
        <Route path="/centers/:id" element={<CentersView />}>
          <Route path="general" element={<div>General Tab</div>} />
        </Route>
        <Route
          path="/centers/:id/actions/edit-meeting"
          element={<div>Edit Meeting Page</div>}
        />
      </Routes>
    </>
  )
}

function renderCentersView(initialPath = '/centers/35/general') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="*" element={<RouteHarness />} />
      </Routes>
    </MemoryRouter>
  )
}

const baseCalendar = {
  id: 91,
  entityType: { id: 4, code: 'calendarEntityType.centers', value: 'CENTERS' },
  frequency: { id: 2, value: 'WEEKLY' },
  nextTenRecurringDates: [[2026, 12, 20]],
}

describe('CentersView meeting header and menu visibility', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'centers')) {
      i18next.addResourceBundle('en-US', 'centers', centersLocale)
    }
    vi.clearAllMocks()
    permissionsState.allowed = new Set([
      'UPDATE_MEETING',
      'CREATE_MEETING',
      'SAVEORUPDATEATTENDANCE_MEETING',
    ])
  })

  afterEach(() => {
    cleanup()
  })

  it('requests groupMembers and collectionMeetingCalendar, renders meeting info, and navigates on Edit Meeting click', async () => {
    retrieveOne14Mock.mockResolvedValue({
      data: {
        id: 35,
        name: 'Center 35',
        hierarchy: '.35.',
        active: true,
        status: { value: 'Active' },
        collectionMeetingCalendar: baseCalendar,
      },
    })

    renderCentersView()

    await screen.findByText('Center Name : Center 35')
    expect(retrieveOne14Mock).toHaveBeenCalledWith(35, undefined, {
      params: { associations: 'groupMembers,collectionMeetingCalendar' },
    })

    expect(screen.getByText(/Next Meeting on:/)).toBeTruthy()
    expect(screen.getByText(/December 20, 2026/)).toBeTruthy()
    expect(screen.getByText(/Meeting Frequency:\s*weekly/)).toBeTruthy()

    const menu = screen.getByTestId('center-actions-menu')
    expect(menu.textContent).toContain('Attendance')
    expect(menu.textContent).not.toContain('Attach Meeting')
    expect(menu.textContent).not.toContain('Edit Meeting')

    const editBtn = screen.getByRole('button', { name: 'Edit Meeting' })
    fireEvent.click(editBtn)

    expect(screen.getByTestId('location-full').textContent).toBe(
      '/centers/35/actions/edit-meeting?calendarId=91'
    )
  })

  it('hides header Edit Meeting button when UPDATE_MEETING is missing, hierarchy mismatches, or entityType is not CENTERS', async () => {
    permissionsState.allowed = new Set(['SAVEORUPDATEATTENDANCE_MEETING'])
    retrieveOne14Mock.mockResolvedValue({
      data: {
        id: 35,
        name: 'Center 35',
        hierarchy: '.35.',
        status: { value: 'Active' },
        collectionMeetingCalendar: baseCalendar,
      },
    })

    renderCentersView()
    await screen.findByText('Center Name : Center 35')
    expect(screen.queryByRole('button', { name: 'Edit Meeting' })).toBeNull()

    cleanup()
    permissionsState.allowed = new Set(['UPDATE_MEETING'])
    retrieveOne14Mock.mockResolvedValue({
      data: {
        id: 35,
        name: 'Center 35',
        hierarchy: '.1.35.',
        status: { value: 'Active' },
        collectionMeetingCalendar: baseCalendar,
      },
    })

    renderCentersView()
    await screen.findByText('Center Name : Center 35')
    expect(screen.queryByRole('button', { name: 'Edit Meeting' })).toBeNull()

    cleanup()
    retrieveOne14Mock.mockResolvedValue({
      data: {
        id: 35,
        name: 'Center 35',
        hierarchy: '.35.',
        status: { value: 'Active' },
        collectionMeetingCalendar: {
          ...baseCalendar,
          entityType: { id: 3, value: 'GROUPS' },
        },
      },
    })

    renderCentersView()
    await screen.findByText('Center Name : Center 35')
    expect(screen.queryByRole('button', { name: 'Edit Meeting' })).toBeNull()
  })

  it('shows Unassigned, N/A, and Attach Meeting only for Active centers without a calendar', async () => {
    retrieveOne14Mock.mockResolvedValue({
      data: {
        id: 35,
        name: 'Center 35',
        hierarchy: '.35.',
        status: { value: 'Active' },
      },
    })

    renderCentersView()
    await screen.findByText('Center Name : Center 35')

    expect(screen.getByText(/Next Meeting on:\s*Unassigned/)).toBeTruthy()
    expect(screen.getByText(/Meeting Frequency:\s*N\/A/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Edit Meeting' })).toBeNull()

    const activeMenu = screen.getByTestId('center-actions-menu')
    expect(activeMenu.textContent).toContain('Attach Meeting')
    expect(activeMenu.textContent).not.toContain('Attendance')

    cleanup()
    retrieveOne14Mock.mockResolvedValue({
      data: {
        id: 35,
        name: 'Center 35',
        hierarchy: '.35.',
        active: false,
        status: { value: 'Pending' },
      },
    })

    renderCentersView()
    await screen.findByText('Center Name : Center 35')
    const pendingMenu = screen.getByTestId('center-actions-menu')
    expect(pendingMenu.textContent).not.toContain('Attach Meeting')
    expect(pendingMenu.textContent).not.toContain('Attendance')
  })
})
