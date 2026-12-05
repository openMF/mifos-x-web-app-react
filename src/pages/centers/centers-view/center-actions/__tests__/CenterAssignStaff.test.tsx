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
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import centersLocale from '@/locales/en-US/centers.json'

const { getMock, postMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
}))

vi.mock('@/lib/axios', () => ({
  default: { get: getMock, post: postMock },
}))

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
      aria-label="Staff"
      value={value}
      disabled={disabled}
      onChange={e => onValueChange(e.target.value)}
    >
      <option value="">Select Staff</option>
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

import CenterAssignStaff from '../CenterAssignStaff'

describe('CenterAssignStaff', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'centers')) {
      i18next.addResourceBundle('en-US', 'centers', centersLocale)
    }
    vi.clearAllMocks()
    getMock.mockResolvedValue({
      data: {
        id: 34,
        name: 'Center 34',
        officeId: 1,
        staffOptions: [{ id: 5, displayName: 'Bob' }],
      },
    })
    postMock.mockResolvedValue({ data: {} })
  })

  afterEach(() => {
    cleanup()
  })

  it('loads the center and assigns staff through the /v1 API paths', async () => {
    render(
      <MemoryRouter initialEntries={['/centers/34/actions/assign-staff']}>
        <Routes>
          <Route
            path="/centers/:id/actions/assign-staff"
            element={<CenterAssignStaff />}
          />
          <Route
            path="/centers/:id/general"
            element={<div>Center detail page</div>}
          />
        </Routes>
      </MemoryRouter>
    )

    await screen.findByRole('option', { name: 'Bob' })
    expect(getMock.mock.calls[0][0]).toBe('/v1/centers/34')

    fireEvent.change(screen.getByLabelText('Staff'), {
      target: { value: '5' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith(
        '/v1/groups/34?command=assignStaff',
        { staffId: 5 }
      )
    })
  })
})
