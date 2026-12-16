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

import type { DropdownOption } from '@/components/custom/navbar/dropdown-options'
import { filterOptionsByPermission } from '@/components/custom/navbar/dropdown-options'
import centersLocale from '@/locales/en-US/centers.json'

const { retrieveOne14Mock, retrieveTemplate6Mock, activate2Mock, canMock } =
  vi.hoisted(() => ({
    retrieveOne14Mock: vi.fn(),
    retrieveTemplate6Mock: vi.fn(),
    activate2Mock: vi.fn(),
    canMock: vi.fn(),
  }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  CentersApi: class {
    retrieveOne14 = retrieveOne14Mock
    retrieveTemplate6 = retrieveTemplate6Mock
    activate2 = activate2Mock
  },
}))

vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({ can: canMock }),
}))

// Radix Select and Dropdown portals do not open reliably in jsdom.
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
      aria-label="Closure Reason"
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

vi.mock('@/components/custom/navbar/Dropdown', () => ({
  default: ({ options }: { options: DropdownOption[] }) => {
    const visible = filterOptionsByPermission(options, canMock)
    return (
      <div data-testid="center-actions-menu">
        {visible.map(opt => (
          <div key={opt.label}>
            <span>{opt.label}</span>
            {opt.children?.map(child => (
              <span key={child.label} data-path={child.path ?? ''}>
                {child.label}
              </span>
            ))}
          </div>
        ))}
      </div>
    )
  },
}))

import CloseCenters from '../CloseCenters'
import CentersView from '../centers-view/CentersView'

function PathDisplay() {
  const location = useLocation()
  return <div data-testid="current-path">{location.pathname}</div>
}

const renderCloseRoute = (initialPath = '/centers/12/actions/close') =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <PathDisplay />
      <Routes>
        <Route path="/centers/:id/actions/close" element={<CloseCenters />} />
        <Route path="/centers/:id/general" element={<div>General tab</div>} />
      </Routes>
    </MemoryRouter>
  )

describe('CloseCenters and CentersView close action', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'centers')) {
      i18next.addResourceBundle('en-US', 'centers', centersLocale)
    }
    vi.clearAllMocks()
    canMock.mockReturnValue(true)
    retrieveTemplate6Mock.mockResolvedValue({
      data: { closureReasons: [{ id: 17, name: 'Inactive' }] },
    })
    activate2Mock.mockResolvedValue({ data: {} })
  })

  afterEach(() => {
    cleanup()
  })

  it('shows Close under More for a Pending center when CLOSE_CENTER is permitted', async () => {
    retrieveOne14Mock.mockResolvedValue({
      data: {
        id: 12,
        name: 'Pending Center',
        active: false,
        status: {
          id: 100,
          code: 'groupingStatusType.pending',
          value: 'Pending',
          description: 'Pending',
        },
      },
    })

    render(
      <MemoryRouter initialEntries={['/centers/12/general']}>
        <Routes>
          <Route path="/centers/:id" element={<CentersView />}>
            <Route path="general" element={<div>General</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    )

    const closeItem = await screen.findByText('Close')
    expect(closeItem.getAttribute('data-path')).toBe('centers/12/actions/close')
  })

  it('hides Close for a Pending center when CLOSE_CENTER permission is missing', async () => {
    canMock.mockImplementation((perm: string) => perm !== 'CLOSE_CENTER')
    retrieveOne14Mock.mockResolvedValue({
      data: {
        id: 12,
        name: 'Pending Center',
        active: false,
        status: {
          id: 100,
          code: 'groupingStatusType.pending',
          value: 'Pending',
          description: 'Pending',
        },
      },
    })

    render(
      <MemoryRouter initialEntries={['/centers/12/general']}>
        <Routes>
          <Route path="/centers/:id" element={<CentersView />}>
            <Route path="general" element={<div>General</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    )

    await screen.findByTestId('center-actions-menu')
    expect(screen.queryByText('Close')).toBeNull()
  })

  it('opens Close form for a Pending center, validates against submittedOnDate, and submits close command', async () => {
    retrieveOne14Mock.mockResolvedValue({
      data: {
        id: 12,
        name: 'Pending Center',
        active: false,
        status: {
          id: 100,
          code: 'groupingStatusType.pending',
          value: 'Pending',
          description: 'Pending',
        },
        timeline: { submittedOnDate: [2025, 6, 15] },
      },
    })

    renderCloseRoute()

    await screen.findByRole('option', { name: 'Inactive' })
    expect(screen.getByTestId('current-path').textContent).toBe(
      '/centers/12/actions/close'
    )

    fireEvent.change(screen.getByLabelText('Closed on date*'), {
      target: { value: '2025-06-10' },
    })
    fireEvent.change(screen.getByLabelText('Closure Reason'), {
      target: { value: '17' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    expect(
      await screen.findByText(
        'The closure date cannot be before the submitted on date.'
      )
    ).toBeTruthy()
    expect(activate2Mock).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Closed on date*'), {
      target: { value: '2025-06-16' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => {
      expect(activate2Mock).toHaveBeenCalledWith(
        12,
        {
          closureDate: '2025-06-16',
          closureReasonId: 17,
          dateFormat: 'yyyy-MM-dd',
          locale: 'en',
        },
        'close'
      )
      expect(screen.getByTestId('current-path').textContent).toBe(
        '/centers/12/general'
      )
    })
  })

  it('validates against activationDate for an Active center', async () => {
    retrieveOne14Mock.mockResolvedValue({
      data: {
        id: 12,
        name: 'Active Center',
        active: true,
        status: {
          id: 300,
          code: 'groupingStatusType.active',
          value: 'Active',
          description: 'Active',
        },
        timeline: {
          submittedOnDate: [2025, 6, 10],
          activatedOnDate: [2025, 6, 15],
        },
      },
    })

    renderCloseRoute()

    await screen.findByRole('option', { name: 'Inactive' })
    fireEvent.change(screen.getByLabelText('Closed on date*'), {
      target: { value: '2025-06-12' },
    })
    fireEvent.change(screen.getByLabelText('Closure Reason'), {
      target: { value: '17' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    expect(
      await screen.findByText(
        'The closure date cannot be before the activation date.'
      )
    ).toBeTruthy()
    expect(activate2Mock).not.toHaveBeenCalled()
  })

  it('redirects back to center general page when center is already Closed', async () => {
    retrieveOne14Mock.mockResolvedValue({
      data: {
        id: 12,
        name: 'Closed Center',
        active: false,
        status: {
          id: 600,
          code: 'groupingStatusType.closed',
          value: 'Closed',
          description: 'Closed',
        },
      },
    })

    renderCloseRoute()

    await waitFor(() => {
      expect(screen.getByTestId('current-path').textContent).toBe(
        '/centers/12/general'
      )
    })
  })
})
