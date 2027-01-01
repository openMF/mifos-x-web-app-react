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

const { retrieveOneMock, retrieveTemplateMock, activateMock } = vi.hoisted(
  () => ({
    retrieveOneMock: vi.fn(),
    retrieveTemplateMock: vi.fn(),
    activateMock: vi.fn(),
  })
)

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  CentersApi: class {
    retrieveOne14 = retrieveOneMock
    retrieveTemplate6 = retrieveTemplateMock
    activate2 = activateMock
  },
}))

vi.mock('@/lib/date-utils', async () => {
  const actual =
    await vi.importActual<typeof import('@/lib/date-utils')>('@/lib/date-utils')
  return {
    ...actual,
    todayInputValue: () => '2026-12-20',
  }
})

// The Radix select does not open in jsdom, so a native select stands in for it.
vi.mock('@/components/ui/select', () => ({
  Select: ({
    value,
    onValueChange,
    disabled,
    children,
  }: {
    value: string
    onValueChange: (value: string) => void
    disabled?: boolean
    children: ReactNode
  }) => (
    <select
      aria-label="Closure Reason*"
      value={value}
      disabled={disabled}
      onChange={e => onValueChange(e.target.value)}
    >
      <option value="">Select Closure Reason</option>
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

import CloseCenters from '../CloseCenters'

const GeneralPage = () => {
  const location = useLocation()
  const state = location.state as { successMessage?: string } | null
  return (
    <div data-testid="general-page">
      {state?.successMessage ?? 'General view'}
    </div>
  )
}

const renderCloseCenters = (initialEntry = '/centers/12/actions/close') =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/centers/:id/actions/close" element={<CloseCenters />} />
        <Route path="/centers/:id/general" element={<GeneralPage />} />
      </Routes>
    </MemoryRouter>
  )

describe('CloseCenters', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'centers')) {
      i18next.addResourceBundle('en-US', 'centers', centersLocale)
    }
    vi.clearAllMocks()
    retrieveTemplateMock.mockResolvedValue({
      data: {
        closureReasons: [{ id: 64, name: 'Moved away' }],
      },
    })
    activateMock.mockResolvedValue({ data: {} })
  })

  afterEach(() => {
    cleanup()
  })

  it('opens the Close form for a Pending center and submits command=close', async () => {
    retrieveOneMock.mockResolvedValue({
      data: {
        id: 12,
        name: 'Pending Center',
        active: false,
        status: {
          id: 100,
          code: 'groupingStatusType.pending',
          value: 'Pending',
        },
        timeline: {
          submittedOnDate: [2026, 12, 10],
        },
      },
    })

    renderCloseCenters()

    await screen.findByRole('option', { name: 'Moved away' })
    expect(screen.queryByTestId('general-page')).toBeNull()

    fireEvent.change(screen.getByLabelText('Closed on date*'), {
      target: { value: '2026-12-15' },
    })
    fireEvent.change(screen.getByLabelText('Closure Reason*'), {
      target: { value: '64' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => {
      expect(activateMock).toHaveBeenCalledWith(
        12,
        {
          closureDate: '2026-12-15',
          closureReasonId: 64,
          dateFormat: 'yyyy-MM-dd',
          locale: 'en',
        },
        'close'
      )
    })

    await screen.findByText('Center closed successfully.')
  })

  it('shows submitted-on date error when closing a Pending center before submission', async () => {
    retrieveOneMock.mockResolvedValue({
      data: {
        id: 12,
        name: 'Pending Center',
        active: false,
        status: {
          id: 100,
          code: 'groupingStatusType.pending',
          value: 'Pending',
        },
        timeline: {
          submittedOnDate: [2026, 12, 10],
        },
      },
    })

    renderCloseCenters()

    await screen.findByRole('option', { name: 'Moved away' })
    fireEvent.change(screen.getByLabelText('Closed on date*'), {
      target: { value: '2026-12-05' },
    })
    fireEvent.change(screen.getByLabelText('Closure Reason*'), {
      target: { value: '64' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    expect(
      await screen.findByText(
        'The closure date cannot be before the submitted on date.'
      )
    ).toBeTruthy()
    expect(activateMock).not.toHaveBeenCalled()
  })

  it('uses submittedOnDate and its message for a Pending center even when activation date is also present', async () => {
    retrieveOneMock.mockResolvedValue({
      data: {
        id: 12,
        name: 'Pending Center With Dates',
        active: false,
        status: {
          id: 100,
          code: 'groupingStatusType.pending',
          value: 'Pending',
        },
        activationDate: [2026, 12, 15],
        timeline: {
          submittedOnDate: [2026, 12, 10],
          activatedOnDate: [2026, 12, 15],
        },
      },
    })

    renderCloseCenters()

    await screen.findByRole('option', { name: 'Moved away' })
    const dateInput = screen.getByLabelText('Closed on date*')
    expect(dateInput.getAttribute('min')).toBe('2026-12-10')

    fireEvent.change(dateInput, {
      target: { value: '2026-12-05' },
    })
    fireEvent.change(screen.getByLabelText('Closure Reason*'), {
      target: { value: '64' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    expect(
      await screen.findByText(
        'The closure date cannot be before the submitted on date.'
      )
    ).toBeTruthy()
    expect(activateMock).not.toHaveBeenCalled()

    // A date after submittedOnDate (even before activatedOnDate) is valid for a Pending center.
    fireEvent.change(dateInput, {
      target: { value: '2026-12-12' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => {
      expect(activateMock).toHaveBeenCalledWith(
        12,
        {
          closureDate: '2026-12-12',
          closureReasonId: 64,
          dateFormat: 'yyyy-MM-dd',
          locale: 'en',
        },
        'close'
      )
    })
  })

  it('shows activation date error when closing an Active center before activation', async () => {
    retrieveOneMock.mockResolvedValue({
      data: {
        id: 12,
        name: 'Active Center',
        active: true,
        status: {
          id: 300,
          code: 'groupingStatusType.active',
          value: 'Active',
        },
        timeline: {
          submittedOnDate: [2026, 12, 1],
          activatedOnDate: [2026, 12, 10],
        },
      },
    })

    renderCloseCenters()

    await screen.findByRole('option', { name: 'Moved away' })
    fireEvent.change(screen.getByLabelText('Closed on date*'), {
      target: { value: '2026-12-05' },
    })
    fireEvent.change(screen.getByLabelText('Closure Reason*'), {
      target: { value: '64' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    expect(
      await screen.findByText(
        'The closure date cannot be before the activation date.'
      )
    ).toBeTruthy()
    expect(activateMock).not.toHaveBeenCalled()
  })

  it.each([
    ['status.code', { code: 'groupingStatusType.closed' }],
    ['status.value', { value: 'Closed' }],
    ['status.id', { id: 600 }],
  ])(
    'redirects an already Closed center identified by %s to general view',
    async (_, status) => {
      retrieveOneMock.mockResolvedValue({
        data: {
          id: 12,
          name: 'Closed Center',
          active: false,
          status,
        },
      })

      renderCloseCenters()

      await screen.findByTestId('general-page')
    }
  )
})
