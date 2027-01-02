/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { retrieveOne15, update13, mockNavigate } = vi.hoisted(() => ({
  retrieveOne15: vi.fn(),
  update13: vi.fn(),
  mockNavigate: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  GroupsApi: class {
    retrieveOne15 = retrieveOne15
    update13 = update13
  },
}))

vi.mock('@/lib/fineract-openapi', () => ({
  getConfiguration: () => ({}),
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

vi.mock('react-router-dom', async () => {
  const actual =
    await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return { ...actual, useNavigate: () => mockNavigate }
})

import EditGroups from '../EditGroups'

describe('EditGroups', () => {
  beforeEach(() => {
    retrieveOne15.mockReset()
    update13.mockReset()
    mockNavigate.mockReset()
  })

  it('sends all edited fields in the update payload instead of only name', async () => {
    retrieveOne15.mockResolvedValue({
      data: {
        id: 7,
        name: 'Old Group',
        staffId: 3,
        staffOptions: [{ id: 3, displayName: 'Officer A' }],
        timeline: {
          submittedOnDate: [2025, 1, 10],
          activatedOnDate: [2025, 1, 15],
        },
      },
    })
    update13.mockResolvedValue({})

    render(
      <MemoryRouter initialEntries={['/groups/7/actions/edit']}>
        <Routes>
          <Route path="/groups/:id/actions/edit" element={<EditGroups />} />
        </Routes>
      </MemoryRouter>
    )

    const nameInput = (await screen.findByLabelText(
      'edit.labelName'
    )) as HTMLInputElement
    await waitFor(() => expect(nameInput.value).toBe('Old Group'))

    fireEvent.change(nameInput, { target: { value: 'New Group' } })
    fireEvent.change(screen.getByLabelText('edit.labelExternalId'), {
      target: { value: 'EXT-42' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'actions.submit' }))

    await waitFor(() => expect(update13).toHaveBeenCalledTimes(1))
    expect(update13).toHaveBeenCalledWith(7, {
      name: 'New Group',
      locale: 'en',
      dateFormat: 'dd MMMM yyyy',
      staffId: 3,
      submittedOnDate: '10 January 2025',
      activationDate: '15 January 2025',
      externalId: 'EXT-42',
    })
  })
})
