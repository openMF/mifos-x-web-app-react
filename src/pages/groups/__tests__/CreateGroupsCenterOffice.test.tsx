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
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import groupsLocale from '@/locales/en-US/groups.json'

const { retrieveOfficesMock, createGroupMock } = vi.hoisted(() => ({
  retrieveOfficesMock: vi.fn(),
  createGroupMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  CentersApi: class {
    retrieveOne14 = vi
      .fn()
      .mockResolvedValue({ data: { id: 35, name: 'Center 35', officeId: 3 } })
  },
  GroupsApi: class {
    create8 = createGroupMock
  },
  OfficesApi: class {
    retrieveOffices = retrieveOfficesMock
  },
  StaffApi: class {
    retrieveAll16 = vi.fn().mockResolvedValue({ data: [] })
  },
}))
vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))

// The real select on purpose: it empties a value that has no option yet.
import CreateGroups from '../CreateGroups'

describe('CreateGroups for a center, with the real office select', () => {
  beforeEach(() => {
    i18next.addResourceBundle('en-US', 'groups', groupsLocale)
    vi.clearAllMocks()
    createGroupMock.mockResolvedValue({ data: { groupId: 9 } })
  })

  afterEach(() => {
    cleanup()
  })

  it('keeps the center office when the office list arrives last', async () => {
    let sendOffices: (value: unknown) => void = () => {}
    retrieveOfficesMock.mockReturnValue(
      new Promise(resolve => {
        sendOffices = resolve
      })
    )
    render(
      <MemoryRouter initialEntries={['/groups/create?centerId=35']}>
        <CreateGroups />
      </MemoryRouter>
    )
    await screen.findByDisplayValue('Center 35')
    await act(async () => sendOffices({ data: [{ id: 3, name: 'Branch' }] }))

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: 'New Group' },
    })
    fireEvent.change(document.querySelector('input[type="date"]')!, {
      target: { value: '2026-12-26' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(
      screen.getByRole('combobox', { name: 'Office*' }).textContent
    ).toContain('Branch')
    await waitFor(() =>
      expect(createGroupMock).toHaveBeenCalledWith(
        expect.objectContaining({ officeId: 3, centerId: 35 })
      )
    )
  })
})
