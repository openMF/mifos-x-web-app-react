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

const {
  retrieveOne15Mock,
  retrieveNewCalendarDetailsMock,
  createCalendarMock,
} = vi.hoisted(() => ({
  retrieveOne15Mock: vi.fn(),
  retrieveNewCalendarDetailsMock: vi.fn(),
  createCalendarMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  GroupsApi: class {
    retrieveOne15 = retrieveOne15Mock
  },
  CalendarApi: class {
    retrieveNewCalendarDetails = retrieveNewCalendarDetailsMock
    createCalendar = createCalendarMock
  },
}))

import AttachMeeting from '../AttachMeeting'

function RouteHarness({
  onNavigateReady,
}: {
  onNavigateReady?: (nav: NavigateFunction) => void
}) {
  const navigate = useNavigate()
  onNavigateReady?.(navigate)
  return (
    <Routes>
      <Route
        path="/groups/:id/actions/attach-meeting"
        element={<AttachMeeting />}
      />
      <Route
        path="/groups/:id/general"
        element={<div data-testid="group-general-page">Group General</div>}
      />
      <Route path="/home" element={<div data-testid="home-page">Home</div>} />
    </Routes>
  )
}

function renderAttachMeeting(
  onNavigateReady?: (nav: NavigateFunction) => void
) {
  return render(
    <MemoryRouter initialEntries={['/groups/42/actions/attach-meeting']}>
      <RouteHarness onNavigateReady={onNavigateReady} />
    </MemoryRouter>
  )
}

describe('AttachMeeting', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'groups')) {
      i18next.addResourceBundle('en-US', 'groups', groupsLocale)
    }
    vi.clearAllMocks()
    retrieveOne15Mock.mockResolvedValue({ data: { name: 'Test Group' } })
    retrieveNewCalendarDetailsMock.mockResolvedValue({
      data: {
        frequencyOptions: [
          { id: 1, value: 'DAILY' },
          { id: 2, value: 'WEEKLY' },
        ],
        repeatsOnDayOptions: [
          { id: 1, value: 'MO' },
          { id: 2, value: 'TU' },
        ],
      },
    })
  })

  afterEach(() => {
    cleanup()
  })

  it('renders recurrence controls without a Repeats? checkbox and associates labels with their select triggers', async () => {
    renderAttachMeeting()

    expect(screen.queryByRole('checkbox')).toBeNull()

    const frequencyTrigger = await screen.findByLabelText(
      groupsLocale.attachMeeting.labelFrequency
    )
    expect(frequencyTrigger.getAttribute('id')).toBe('meeting-frequency')

    const intervalTrigger = screen.getByLabelText(
      groupsLocale.attachMeeting.labelInterval
    )
    expect(intervalTrigger.getAttribute('id')).toBe('meeting-interval')
  })

  it('always submits repeating: true and navigates to group general page on success when still active', async () => {
    createCalendarMock.mockResolvedValue({ data: { resourceId: 1 } })
    renderAttachMeeting()

    const submitButton = screen.getByRole('button', { name: 'Submit' })
    fireEvent.click(submitButton)

    await waitFor(() => {
      expect(createCalendarMock).toHaveBeenCalledWith(
        'groups',
        42,
        expect.objectContaining({
          repeating: 'true',
          frequency: '1',
          interval: '1',
        })
      )
      expect(screen.getByTestId('group-general-page')).toBeTruthy()
    })
  })

  it('does not navigate back to group page if user leaves before createCalendar resolves', async () => {
    let resolveCreate: (value: unknown) => void = () => {}
    createCalendarMock.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveCreate = resolve
        })
    )

    let navigateRef: NavigateFunction | undefined
    renderAttachMeeting(nav => {
      navigateRef = nav
    })

    const submitButton = screen.getByRole('button', { name: 'Submit' })
    fireEvent.click(submitButton)

    expect(createCalendarMock).toHaveBeenCalledTimes(1)

    await act(async () => {
      navigateRef?.('/home')
    })
    expect(screen.getByTestId('home-page')).toBeTruthy()

    await act(async () => {
      resolveCreate({ data: { resourceId: 1 } })
    })

    expect(screen.getByTestId('home-page')).toBeTruthy()
    expect(screen.queryByTestId('group-general-page')).toBeNull()
  })
})
