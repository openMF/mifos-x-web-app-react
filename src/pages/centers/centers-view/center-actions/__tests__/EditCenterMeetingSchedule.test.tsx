/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { ReactNode } from 'react'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import i18next from 'i18next'
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
  type NavigateFunction,
} from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import centersLocale from '@/locales/en-US/centers.json'

const {
  retrieveCalendarMock,
  updateCalendarMock,
  retrieveOne14Mock,
  businessDateMock,
} = vi.hoisted(() => ({
  retrieveCalendarMock: vi.fn(),
  updateCalendarMock: vi.fn(),
  retrieveOne14Mock: vi.fn(),
  businessDateMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  CalendarApi: class {
    retrieveCalendar = retrieveCalendarMock
    updateCalendar = updateCalendarMock
  },
  CentersApi: class {
    retrieveOne14 = retrieveOne14Mock
  },
}))

vi.mock('@/lib/business-date', () => ({
  currentBusinessDate: businessDateMock,
}))

vi.mock('@/components/ui/select', () => ({
  Select: ({
    value,
    onValueChange,
    disabled,
    children,
  }: {
    value: string
    onValueChange: (val: string) => void
    disabled?: boolean
    children: ReactNode
  }) => (
    <select
      aria-label={centersLocale.editMeetingSchedule.labelPresentMeetingDate}
      value={value}
      disabled={disabled}
      onChange={e => onValueChange(e.target.value)}
    >
      <option value="">Select</option>
      {children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: ReactNode }) => (
    <option value={value}>{children}</option>
  ),
}))

import EditCenterMeetingSchedule from '../EditCenterMeetingSchedule'

function RouteHarness({
  onNavigateReady,
}: {
  onNavigateReady?: (nav: NavigateFunction) => void
}) {
  const location = useLocation()
  const navigate = useNavigate()
  onNavigateReady?.(navigate)
  return (
    <>
      <div data-testid="location-full">
        {location.pathname + location.search}
      </div>
      <Routes>
        <Route
          path="/centers/:id/actions/edit-meeting-schedule"
          element={<EditCenterMeetingSchedule />}
        />
        <Route
          path="/centers/:id/general"
          element={<div>Center General Page</div>}
        />
      </Routes>
    </>
  )
}

function renderSchedulePage(
  initialEntry = '/centers/35/actions/edit-meeting-schedule?calendarId=91',
  onNavigateReady?: (nav: NavigateFunction) => void
) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="*"
          element={<RouteHarness onNavigateReady={onNavigateReady} />}
        />
      </Routes>
    </MemoryRouter>
  )
}

describe('EditCenterMeetingSchedule', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'centers')) {
      i18next.addResourceBundle('en-US', 'centers', centersLocale)
    }
    vi.clearAllMocks()
    businessDateMock.mockResolvedValue('2026-12-10')
    retrieveOne14Mock.mockResolvedValue({ data: { id: 35, name: 'Center 35' } })
    retrieveCalendarMock.mockResolvedValue({
      data: {
        id: 91,
        nextTenRecurringDates: [
          [2026, 12, 20],
          [2026, 12, 27],
        ],
      },
    })
    updateCalendarMock.mockResolvedValue({ data: {} })
  })

  afterEach(() => {
    cleanup()
  })

  it('loads recurring dates with template=true, validates businessDate min, and submits reschedule payload', async () => {
    renderSchedulePage()

    await screen.findByRole('option', { name: 'December 20, 2026' })
    expect(retrieveCalendarMock).toHaveBeenCalledWith(91, 'centers', 35, {
      params: { template: true },
    })

    const presentSelect = screen.getByLabelText(
      centersLocale.editMeetingSchedule.labelPresentMeetingDate
    ) as HTMLSelectElement
    const newDateInput = screen.getByLabelText(
      centersLocale.editMeetingSchedule.labelNewMeetingDate
    ) as HTMLInputElement

    expect(newDateInput.min).toBe('2026-12-10')

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(
      await screen.findByText(
        centersLocale.editMeetingSchedule.errors.presentDateRequired
      )
    ).toBeTruthy()
    expect(
      screen.getByText(centersLocale.editMeetingSchedule.errors.newDateRequired)
    ).toBeTruthy()
    expect(updateCalendarMock).not.toHaveBeenCalled()

    fireEvent.change(presentSelect, { target: { value: '2026-12-20' } })
    fireEvent.change(newDateInput, { target: { value: '2026-12-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(
      await screen.findByText(
        centersLocale.editMeetingSchedule.errors.dateBeforeBusinessDate
      )
    ).toBeTruthy()
    expect(updateCalendarMock).not.toHaveBeenCalled()

    businessDateMock.mockResolvedValueOnce('2026-12-25')
    fireEvent.change(newDateInput, { target: { value: '2026-12-22' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => {
      expect(newDateInput.min).toBe('2026-12-25')
    })
    expect(
      await screen.findByText(
        centersLocale.editMeetingSchedule.errors.dateBeforeBusinessDate
      )
    ).toBeTruthy()
    expect(updateCalendarMock).not.toHaveBeenCalled()

    businessDateMock.mockRejectedValueOnce(new Error('network down'))
    fireEvent.change(newDateInput, { target: { value: '2026-12-22' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(
      await screen.findByText(
        centersLocale.editMeetingSchedule.errors.failedRefreshBusinessDate
      )
    ).toBeTruthy()
    expect(newDateInput.min).toBe('2026-12-25')
    expect(updateCalendarMock).not.toHaveBeenCalled()

    businessDateMock.mockResolvedValueOnce('2026-12-10')
    fireEvent.change(newDateInput, { target: { value: '2026-12-22' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => {
      expect(updateCalendarMock).toHaveBeenCalledTimes(1)
    })

    const [entityType, entityId, calendarId, rawBody] =
      updateCalendarMock.mock.calls[0]
    expect(entityType).toBe('centers')
    expect(entityId).toBe(35)
    expect(calendarId).toBe(91)
    expect(JSON.parse(rawBody)).toEqual({
      presentMeetingDate: '20 December 2026',
      newMeetingDate: '22 December 2026',
      reschedulebasedOnMeetingDates: true,
      dateFormat: 'dd MMMM yyyy',
      locale: 'en',
    })

    await waitFor(() => {
      expect(screen.getByTestId('location-full').textContent).toBe(
        '/centers/35/general'
      )
    })
  })

  it('clears stale presentMeetingDate and newMeetingDate when route calendar changes', async () => {
    let nav: NavigateFunction | undefined
    renderSchedulePage(
      '/centers/35/actions/edit-meeting-schedule?calendarId=91',
      navigateFn => {
        nav = navigateFn
      }
    )

    await screen.findByRole('option', { name: 'December 20, 2026' })
    const presentSelect = screen.getByLabelText(
      centersLocale.editMeetingSchedule.labelPresentMeetingDate
    ) as HTMLSelectElement
    const newDateInput = screen.getByLabelText(
      centersLocale.editMeetingSchedule.labelNewMeetingDate
    ) as HTMLInputElement

    fireEvent.change(presentSelect, { target: { value: '2026-12-20' } })
    fireEvent.change(newDateInput, { target: { value: '2026-12-22' } })
    expect(presentSelect.value).toBe('2026-12-20')
    expect(newDateInput.value).toBe('2026-12-22')

    retrieveCalendarMock.mockResolvedValueOnce({
      data: {
        id: 92,
        nextTenRecurringDates: [[2027, 1, 10]],
      },
    })

    act(() => {
      nav?.('/centers/35/actions/edit-meeting-schedule?calendarId=92')
    })

    await screen.findByRole('option', { name: 'January 10, 2027' })
    expect(presentSelect.value).toBe('')
    expect(newDateInput.value).toBe('')
  })

  it('shows retryable error without wall-date fallback when business date lookup rejects on load', async () => {
    businessDateMock.mockRejectedValueOnce(new Error('network down'))

    renderSchedulePage()

    expect(
      await screen.findByText(
        centersLocale.editMeetingSchedule.errors.failedRefreshBusinessDate
      )
    ).toBeTruthy()
    const newDateInput = screen.getByLabelText(
      centersLocale.editMeetingSchedule.labelNewMeetingDate
    ) as HTMLInputElement
    expect(newDateInput.min).toBe('')
  })
})
