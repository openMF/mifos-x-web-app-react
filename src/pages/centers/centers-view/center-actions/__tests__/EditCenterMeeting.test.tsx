/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { ReactNode } from 'react'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import centersLocale from '@/locales/en-US/centers.json'

const {
  retrieveCalendarMock,
  updateCalendarMock,
  retrieveOne14Mock,
  currentBusinessDateMock,
  selectCounter,
} = vi.hoisted(() => ({
  retrieveCalendarMock: vi.fn(),
  updateCalendarMock: vi.fn(),
  retrieveOne14Mock: vi.fn(),
  currentBusinessDateMock: vi.fn(),
  selectCounter: { idx: 0 },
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
  currentBusinessDate: currentBusinessDateMock,
}))

vi.mock('@/components/ui/select', () => {
  const labels = [
    'Repetition Frequency*',
    'Repetition Interval*',
    'Repeats on Day*',
  ]
  return {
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
    }) => {
      const label = labels[selectCounter.idx % labels.length]
      selectCounter.idx += 1
      return (
        <select
          aria-label={label}
          value={value}
          disabled={disabled}
          onChange={e => onValueChange(e.target.value)}
        >
          <option value="">Select</option>
          {children}
        </select>
      )
    },
    SelectTrigger: () => null,
    SelectValue: () => null,
    SelectContent: ({ children }: { children: ReactNode }) => <>{children}</>,
    SelectItem: ({
      value,
      children,
    }: {
      value: string
      children: ReactNode
    }) => <option value={value}>{children}</option>,
  }
})

import EditCenterMeeting from '../EditCenterMeeting'

function RouteHarness() {
  const location = useLocation()
  return (
    <>
      <div data-testid="location-full">
        {location.pathname + location.search}
      </div>
      <Routes>
        <Route
          path="/centers/:id/actions/edit-meeting"
          element={<EditCenterMeeting />}
        />
        <Route
          path="/centers/:id/actions/edit-meeting-schedule"
          element={<div>Edit Meeting Schedule Page</div>}
        />
        <Route
          path="/centers/:id/general"
          element={<div>Center General Page</div>}
        />
      </Routes>
    </>
  )
}

function renderEditMeeting(
  initialEntry = '/centers/35/actions/edit-meeting?calendarId=91'
) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="*" element={<RouteHarness />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('EditCenterMeeting', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'centers')) {
      i18next.addResourceBundle('en-US', 'centers', centersLocale)
    }
    vi.clearAllMocks()
    selectCounter.idx = 0
    currentBusinessDateMock.mockResolvedValue('2026-12-10')
    retrieveOne14Mock.mockResolvedValue({ data: { id: 35, name: 'Center 35' } })
    retrieveCalendarMock.mockResolvedValue({
      data: {
        id: 91,
        startDate: [2026, 5, 10],
        frequency: { id: 2, value: 'WEEKLY' },
        interval: -1,
        repeatsOnDay: { id: 2, value: 'TU' },
        frequencyOptions: [
          { id: 1, value: 'DAILY' },
          { id: 2, value: 'WEEKLY' },
          { id: 3, value: 'MONTHLY' },
          { id: 4, value: 'YEARLY' },
        ],
        repeatsOnDayOptions: [
          { id: 1, value: 'MO' },
          { id: 2, value: 'TU' },
          { id: 3, value: 'WE' },
        ],
      },
    })
    updateCalendarMock.mockResolvedValue({ data: {} })
  })

  afterEach(() => {
    cleanup()
  })

  it('fetches calendar template with template=true, normalizes negative interval to 1, and submits PUT payload', async () => {
    renderEditMeeting()

    const dateInput = (await screen.findByLabelText(
      centersLocale.editMeeting.labelEffectiveFrom
    )) as HTMLInputElement

    await waitFor(() => {
      expect(dateInput.value).toBe('2026-05-10')
    })

    expect(retrieveCalendarMock).toHaveBeenCalledWith(91, 'centers', 35, {
      params: { template: true },
    })

    const selects = screen.getAllByRole('combobox') as HTMLSelectElement[]
    expect(selects[0].value).toBe('2')
    expect(selects[1].value).toBe('1')
    expect(selects[2].value).toBe('2')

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
      startDate: '10 May 2026',
      frequency: 2,
      interval: '1',
      repeatsOnDay: 2,
      repeating: true,
      typeId: '1',
      dateFormat: 'dd MMMM yyyy',
      locale: 'en',
    })
    expect(JSON.parse(rawBody)).not.toHaveProperty('title')

    await waitFor(() => {
      expect(screen.getByTestId('location-full').textContent).toBe(
        '/centers/35/general'
      )
    })
  })

  it('hides Repeats on Day and omits repeatsOnDay when frequency is not weekly, and updates interval options per frequency', async () => {
    renderEditMeeting()
    await screen.findByLabelText(centersLocale.editMeeting.labelEffectiveFrom)

    await waitFor(() => {
      expect(screen.getAllByRole('combobox')).toHaveLength(3)
    })

    selectCounter.idx = 0
    const freqSelect = screen.getAllByRole('combobox')[0] as HTMLSelectElement
    fireEvent.change(freqSelect, { target: { value: '3' } })

    await waitFor(() => {
      expect(screen.getAllByRole('combobox')).toHaveLength(2)
    })

    const intervalSelect = screen.getAllByRole(
      'combobox'
    )[1] as HTMLSelectElement
    const monthlyOptions = Array.from(intervalSelect.options)
      .map(o => o.value)
      .filter(Boolean)
    expect(monthlyOptions).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      '10',
      '11',
    ])

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => {
      expect(updateCalendarMock).toHaveBeenCalledTimes(1)
    })

    const parsedBody = JSON.parse(updateCalendarMock.mock.calls[0][3])
    expect(parsedBody).not.toHaveProperty('repeatsOnDay')
    expect(parsedBody.frequency).toBe(3)
  })

  it('navigates to Edit Meeting Schedule when clicking Edit Schedule button and enforces required date validation', async () => {
    renderEditMeeting()
    const dateInput = (await screen.findByLabelText(
      centersLocale.editMeeting.labelEffectiveFrom
    )) as HTMLInputElement

    await waitFor(() => {
      expect(dateInput.value).toBe('2026-05-10')
    })

    selectCounter.idx = 0
    fireEvent.change(dateInput, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(
      screen.getByText(centersLocale.editMeeting.errors.dateRequired)
    ).toBeTruthy()
    expect(updateCalendarMock).not.toHaveBeenCalled()

    fireEvent.click(
      screen.getByRole('button', {
        name: centersLocale.editMeeting.editSchedule,
      })
    )
    expect(screen.getByTestId('location-full').textContent).toBe(
      '/centers/35/actions/edit-meeting-schedule?calendarId=91'
    )
  })

  it('offers intervals 1-3 for both weekly and daily and does not reload on language change', async () => {
    retrieveCalendarMock.mockResolvedValue({
      data: {
        id: 91,
        startDate: [2026, 5, 10],
        frequency: { id: 2, value: 'WEEKLY' },
        interval: 3,
        repeatsOnDay: { id: 2, value: 'TU' },
        frequencyOptions: [
          { id: 1, value: 'DAILY' },
          { id: 2, value: 'WEEKLY' },
        ],
        repeatsOnDayOptions: [{ id: 2, value: 'TU' }],
      },
    })

    renderEditMeeting()

    const dateInput = (await screen.findByLabelText(
      centersLocale.editMeeting.labelEffectiveFrom
    )) as HTMLInputElement

    await waitFor(() => {
      expect(dateInput.value).toBe('2026-05-10')
    })

    const selects = screen.getAllByRole('combobox') as HTMLSelectElement[]
    expect(selects[1].value).toBe('3')
    expect(
      Array.from(selects[1].options)
        .map(o => o.value)
        .filter(Boolean)
    ).toEqual(['1', '2', '3'])

    selectCounter.idx = 0
    fireEvent.change(selects[0], { target: { value: '1' } })
    await waitFor(() => {
      expect(screen.getAllByRole('combobox')).toHaveLength(2)
    })

    const dailyIntervalSelect = screen.getAllByRole(
      'combobox'
    )[1] as HTMLSelectElement
    expect(
      Array.from(dailyIntervalSelect.options)
        .map(o => o.value)
        .filter(Boolean)
    ).toEqual(['1', '2', '3'])

    fireEvent.change(dateInput, { target: { value: '2026-06-15' } })
    await i18next.changeLanguage('es-ES')

    expect(retrieveCalendarMock).toHaveBeenCalledTimes(1)
    expect(dateInput.value).toBe('2026-06-15')
    expect(
      (screen.getAllByRole('combobox')[0] as HTMLSelectElement).value
    ).toBe('1')
    await i18next.changeLanguage('en-US')
  })

  it('rejects a changed past effective date, preserves monthly recurrence fields, and disables Edit Schedule while submitting', async () => {
    retrieveCalendarMock.mockResolvedValue({
      data: {
        id: 91,
        startDate: [2026, 5, 10],
        frequency: { id: 3, value: 'MONTHLY' },
        interval: 2,
        repeatsOnDayOfMonth: 15,
        repeatsOnNthDayOfMonth: { id: 1, value: 'FIRST' },
        repeatsOnDay: { id: 1, value: 'MO' },
      },
    })

    let resolveUpdate: () => void = () => {}
    updateCalendarMock.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolveUpdate = resolve
        })
    )

    renderEditMeeting()

    const dateInput = (await screen.findByLabelText(
      centersLocale.editMeeting.labelEffectiveFrom
    )) as HTMLInputElement

    await waitFor(() => {
      expect(dateInput.value).toBe('2026-05-10')
    })

    fireEvent.change(dateInput, { target: { value: '2026-12-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(
      await screen.findByText(centersLocale.editMeeting.errors.dateInPast)
    ).toBeTruthy()
    expect(updateCalendarMock).not.toHaveBeenCalled()

    currentBusinessDateMock.mockResolvedValueOnce('2026-12-20')
    fireEvent.change(dateInput, { target: { value: '2026-12-15' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(
      await screen.findByText(centersLocale.editMeeting.errors.dateInPast)
    ).toBeTruthy()
    expect(updateCalendarMock).not.toHaveBeenCalled()

    currentBusinessDateMock.mockRejectedValueOnce(new Error('network down'))
    fireEvent.change(dateInput, { target: { value: '2026-12-25' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(
      await screen.findByText(
        centersLocale.editMeeting.errors.failedRefreshBusinessDate
      )
    ).toBeTruthy()
    expect(updateCalendarMock).not.toHaveBeenCalled()

    fireEvent.change(dateInput, { target: { value: '2026-05-10' } })
    const editScheduleBtn = screen.getByRole('button', {
      name: centersLocale.editMeeting.editSchedule,
    }) as HTMLButtonElement
    expect(editScheduleBtn.disabled).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() => {
      expect(updateCalendarMock).toHaveBeenCalledTimes(1)
    })
    expect(editScheduleBtn.disabled).toBe(true)

    const savedPayload = JSON.parse(updateCalendarMock.mock.calls[0][3])
    expect(savedPayload).toMatchObject({
      frequency: 3,
      interval: '2',
      repeatsOnDayOfMonth: 15,
      repeatsOnNthDayOfMonth: 1,
      repeatsOnDay: 1,
    })

    resolveUpdate()
    await waitFor(() => {
      expect(screen.getByTestId('location-full').textContent).toBe(
        '/centers/35/general'
      )
    })
  })

  it('shows business date lookup failure on load instead of falling back to browser date', async () => {
    currentBusinessDateMock.mockRejectedValueOnce(new Error('unavailable'))

    renderEditMeeting()

    expect(
      await screen.findByText(
        centersLocale.editMeeting.errors.failedRefreshBusinessDate
      )
    ).toBeTruthy()
  })
})
