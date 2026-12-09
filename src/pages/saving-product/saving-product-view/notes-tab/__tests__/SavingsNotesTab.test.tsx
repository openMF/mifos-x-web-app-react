/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'

const { retrieveOne25, addNewNote, updateNote, deleteNote } = vi.hoisted(
  () => ({
    retrieveOne25: vi.fn(),
    addNewNote: vi.fn(),
    updateNote: vi.fn(),
    deleteNote: vi.fn(),
  })
)

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  SavingsAccountApi: class {
    retrieveOne25 = retrieveOne25
  },
  NotesApi: class {
    addNewNote = addNewNote
    updateNote = updateNote
    deleteNote = deleteNote
  },
}))

import SavingsNotesTab from '../SavingsNotesTab'

const renderNotesTab = () =>
  render(
    <MemoryRouter initialEntries={['/clients/1/savings-accounts/42/notes']}>
      <Routes>
        <Route
          path="/clients/:clientId/savings-accounts/:accountId/notes"
          element={<SavingsNotesTab />}
        />
      </Routes>
    </MemoryRouter>
  )

describe('SavingsNotesTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true)
    )
    vi.stubGlobal('alert', vi.fn())
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('uses NotesApi with savings resourceType for add, edit, and delete note requests', async () => {
    retrieveOne25.mockResolvedValue({
      data: {
        notes: [
          {
            id: 7,
            note: 'Existing note',
            createdByUsername: 'mifos',
          },
        ],
      },
    })
    addNewNote.mockResolvedValue({ data: { resourceId: 8 } })
    updateNote.mockResolvedValue({ data: { resourceId: 7 } })
    deleteNote.mockResolvedValue({ data: { resourceId: 7 } })

    renderNotesTab()

    await waitFor(() => {
      expect(screen.getByText('Existing note')).toBeTruthy()
    })

    const input = screen.getByPlaceholderText(/write a note/i)
    fireEvent.change(input, { target: { value: '  New savings note  ' } })
    fireEvent.click(screen.getByRole('button', { name: /\+\s*add/i }))

    await waitFor(() => {
      expect(addNewNote).toHaveBeenCalledWith('savings', 42, {
        note: 'New savings note',
      })
    })

    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }))
    const inputs = screen.getAllByRole('textbox')
    fireEvent.change(inputs[1], { target: { value: '  Updated note  ' } })
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => {
      expect(updateNote).toHaveBeenCalledWith('savings', 42, 7, {
        note: 'Updated note',
      })
    })

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }))

    await waitFor(() => {
      expect(deleteNote).toHaveBeenCalledWith('savings', 42, 7)
    })
  })
})
