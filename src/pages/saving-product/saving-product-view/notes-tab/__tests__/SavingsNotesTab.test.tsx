/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

/**
 * A small stand-in for Fineract: notes live only under /savings/{id}/notes,
 * and the savings account response never carries them.
 */
const server = vi.hoisted(() => ({
  notes: [] as { id: number; note: string; createdByUsername: string }[],
  calls: [] as unknown[][],
}))

vi.mock('@/fineract-api', () => {
  const record = (...call: unknown[]) => {
    server.calls.push(call)
    if (call[1] !== 'savings' || call[2] !== 42) {
      return Promise.reject(new Error('Note resource not supported'))
    }
    return Promise.resolve({ data: {} })
  }
  return {
    Configuration: class {},
    SavingsAccountApi: class {
      retrieveOne25 = async () => ({ data: { id: 42, accountNo: '000000042' } })
    },
    NotesApi: class {
      retrieveNotesByResource = async (type: string, id: number) => {
        await record('list', type, id)
        return { data: [...server.notes] }
      }
      addNewNote = async (type: string, id: number, body: { note: string }) => {
        await record('add', type, id, body)
        server.notes.push({ id: 8, createdByUsername: 'mifos', ...body })
      }
      updateNote = async (
        type: string,
        id: number,
        noteId: number,
        body: { note: string }
      ) => {
        await record('update', type, id, noteId, body)
        server.notes = server.notes.map(n =>
          n.id === noteId ? { ...n, ...body } : n
        )
      }
      deleteNote = async (type: string, id: number, noteId: number) => {
        await record('delete', type, id, noteId)
        server.notes = server.notes.filter(n => n.id !== noteId)
      }
    },
  }
})

import SavingsNotesTab from '../SavingsNotesTab'

const renderNotesTab = () =>
  render(
    <MemoryRouter initialEntries={['/clients/1/savings-accounts/42/notes']}>
      <Routes>
        <Route
          path="/clients/:groupId/savings-accounts/:accountId/notes"
          element={<SavingsNotesTab />}
        />
      </Routes>
    </MemoryRouter>
  )

describe('SavingsNotesTab', () => {
  beforeEach(() => {
    server.notes = [
      { id: 7, note: 'Existing note', createdByUsername: 'mifos' },
    ]
    server.calls = []
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true)
    )
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it("lists the account's saved notes", async () => {
    renderNotesTab()

    expect(await screen.findByText('Existing note')).toBeTruthy()
    expect(server.calls).toEqual([['list', 'savings', 42]])
  })

  it('shows a note after adding it', async () => {
    renderNotesTab()
    await screen.findByText('Existing note')

    fireEvent.change(screen.getByPlaceholderText(/write a note/i), {
      target: { value: '  New savings note  ' },
    })
    fireEvent.click(screen.getByRole('button', { name: /add/i }))

    expect(await screen.findByText('New savings note')).toBeTruthy()
    expect(server.calls).toContainEqual([
      'add',
      'savings',
      42,
      { note: 'New savings note' },
    ])
  })

  it('shows the new text after editing a note', async () => {
    renderNotesTab()
    await screen.findByText('Existing note')

    fireEvent.click(screen.getByRole('button', { name: /edit/i }))
    fireEvent.change(screen.getByDisplayValue('Existing note'), {
      target: { value: 'Updated note' },
    })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))

    expect(await screen.findByText('Updated note')).toBeTruthy()
    expect(server.calls).toContainEqual([
      'update',
      'savings',
      42,
      7,
      { note: 'Updated note' },
    ])
  })

  it('removes a note after deleting it', async () => {
    renderNotesTab()
    await screen.findByText('Existing note')

    fireEvent.click(screen.getByRole('button', { name: /delete/i }))

    await screen.findByText('No notes have been added.')
    expect(screen.queryByText('Existing note')).toBeNull()
    expect(server.calls).toContainEqual(['delete', 'savings', 42, 7])
  })
})
