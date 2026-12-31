/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  ResultsetColumnHeaderDataColumnDisplayTypeEnum as DisplayType,
  type ResultsetColumnHeaderData,
} from '@/fineract-api'

const mockApi = vi.hoisted(() => ({
  fetchDatatableResultSet: vi.fn(),
  createEntry: vi.fn(),
  updateSingleRowEntry: vi.fn(),
  updateMultiRowEntry: vi.fn(),
  deleteSingleRowEntry: vi.fn(),
  deleteMultiRowEntry: vi.fn(),
}))

vi.mock('@/lib/datatables-api', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/datatables-api')>()
  return {
    ...actual,
    ...mockApi,
  }
})

vi.mock('../DatatableCell', () => ({
  default: ({ value }: { value: unknown }) => (
    <span>{String(value ?? '')}</span>
  ),
}))

vi.mock('../DatatableEntryDialog', () => ({
  default: ({
    open,
    title,
    onSubmit,
  }: {
    open: boolean
    title: string
    onSubmit: (payload: Record<string, unknown>) => Promise<void>
  }) =>
    open ? (
      <div data-testid="entry-dialog">
        <span>{title}</span>
        <button type="button" onClick={() => onSubmit({ note: 'saved' })}>
          Mock Submit
        </button>
      </div>
    ) : null,
}))

import EntityDatatableTab from '../EntityDatatableTab'

const singleHeaders: ResultsetColumnHeaderData[] = [
  { columnName: 'client_id', columnDisplayType: DisplayType.Integer },
  { columnName: 'note', columnDisplayType: DisplayType.String },
]

const multiHeaders: ResultsetColumnHeaderData[] = [
  { columnName: 'id', columnDisplayType: DisplayType.Integer },
  { columnName: 'client_id', columnDisplayType: DisplayType.Integer },
  { columnName: 'note', columnDisplayType: DisplayType.String },
]

afterEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

describe('EntityDatatableTab', () => {
  it('shows a loading indicator until data arrives and uses formatted heading', async () => {
    let resolveLoad!: (value: unknown) => void
    mockApi.fetchDatatableResultSet.mockReturnValue(
      new Promise(resolve => {
        resolveLoad = resolve
      })
    )

    render(<EntityDatatableTab entityId={1} datatableName="client_extra" />)
    expect(screen.getByText('Client Extra')).toBeTruthy()
    expect(screen.getByText('Loading…')).toBeTruthy()

    resolveLoad({
      columnHeaders: singleHeaders,
      data: [{ row: [1, 'hello'] }],
    })

    await waitFor(() => expect(screen.queryByText('Loading…')).toBeNull())
    expect(screen.getByText('hello')).toBeTruthy()
  })

  it('uses the custom heading prop when provided', async () => {
    mockApi.fetchDatatableResultSet.mockResolvedValue({
      columnHeaders: singleHeaders,
      data: [],
    })

    render(
      <EntityDatatableTab
        entityId={1}
        datatableName="client_extra"
        heading="Custom Title"
      />
    )

    expect(screen.getByText('Custom Title')).toBeTruthy()
    await waitFor(() => expect(screen.getByText('No entry yet.')).toBeTruthy())
  })

  it('does not fetch when entityId is missing', async () => {
    render(<EntityDatatableTab datatableName="client_extra" />)

    await waitFor(() => expect(screen.queryByText('Loading…')).toBeNull())
    expect(mockApi.fetchDatatableResultSet).not.toHaveBeenCalled()
    expect(screen.getByText('No entry yet.')).toBeTruthy()
  })

  it('shows the server error message when loading fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    mockApi.fetchDatatableResultSet.mockRejectedValue({
      response: { data: { defaultUserMessage: 'Table not readable' } },
    })

    render(<EntityDatatableTab entityId={5} datatableName="client_extra" />)

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe('Table not readable')
    )
  })

  it('shows the fallback error message when the error has no API message', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    mockApi.fetchDatatableResultSet.mockRejectedValue(new Error('network'))

    render(<EntityDatatableTab entityId={5} datatableName="client_extra" />)

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'Could not load this data table.'
      )
    )
  })

  it('renders a multi-row table when headers contain an id column', async () => {
    mockApi.fetchDatatableResultSet.mockResolvedValue({
      columnHeaders: multiHeaders,
      data: [{ row: [101, 5, 'First'] }, { row: [102, 5, 'Second'] }],
    })

    render(<EntityDatatableTab entityId={5} datatableName="client_notes" />)

    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    expect(screen.getByText('First')).toBeTruthy()
    expect(screen.getByText('Second')).toBeTruthy()
  })

  it('discards stale responses when entityId changes before load completes', async () => {
    let resolveFirst!: (value: unknown) => void
    let resolveSecond!: (value: unknown) => void

    mockApi.fetchDatatableResultSet
      .mockReturnValueOnce(
        new Promise(resolve => {
          resolveFirst = resolve
        })
      )
      .mockReturnValueOnce(
        new Promise(resolve => {
          resolveSecond = resolve
        })
      )

    const { rerender } = render(
      <EntityDatatableTab entityId={1} datatableName="client_extra" />
    )
    rerender(<EntityDatatableTab entityId={2} datatableName="client_extra" />)

    resolveSecond({
      columnHeaders: singleHeaders,
      data: [{ row: [2, 'Entity 2 note'] }],
    })
    await waitFor(() => expect(screen.getByText('Entity 2 note')).toBeTruthy())

    resolveFirst({
      columnHeaders: singleHeaders,
      data: [{ row: [1, 'Stale Entity 1 note'] }],
    })
    await Promise.resolve()
    expect(screen.getByText('Entity 2 note')).toBeTruthy()
    expect(screen.queryByText('Stale Entity 1 note')).toBeNull()
  })

  it('does not delete when confirm is cancelled', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    mockApi.fetchDatatableResultSet.mockResolvedValue({
      columnHeaders: singleHeaders,
      data: [{ row: [5, 'keep me'] }],
    })

    render(<EntityDatatableTab entityId={5} datatableName="client_extra" />)
    await waitFor(() => expect(screen.getByText('keep me')).toBeTruthy())

    fireEvent.click(screen.getByRole('button', { name: 'Delete entry' }))
    expect(mockApi.deleteSingleRowEntry).not.toHaveBeenCalled()
  })

  it('deletes a single-row entry and reloads when confirmed', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    mockApi.deleteSingleRowEntry.mockResolvedValue(undefined)
    mockApi.fetchDatatableResultSet
      .mockResolvedValueOnce({
        columnHeaders: singleHeaders,
        data: [{ row: [5, 'delete me'] }],
      })
      .mockResolvedValueOnce({
        columnHeaders: singleHeaders,
        data: [],
      })

    render(<EntityDatatableTab entityId={5} datatableName="client_extra" />)
    await waitFor(() => expect(screen.getByText('delete me')).toBeTruthy())

    fireEvent.click(screen.getByRole('button', { name: 'Delete entry' }))
    await waitFor(() =>
      expect(mockApi.deleteSingleRowEntry).toHaveBeenCalledWith(
        'client_extra',
        5
      )
    )
    await waitFor(() => expect(screen.getByText('No entry yet.')).toBeTruthy())
  })

  it('deletes a multi-row entry with its row id and reloads when confirmed', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    mockApi.deleteMultiRowEntry.mockResolvedValue(undefined)
    mockApi.fetchDatatableResultSet
      .mockResolvedValueOnce({
        columnHeaders: multiHeaders,
        data: [{ row: [77, 5, 'row note'] }],
      })
      .mockResolvedValueOnce({
        columnHeaders: multiHeaders,
        data: [],
      })

    render(<EntityDatatableTab entityId={5} datatableName="client_notes" />)
    await waitFor(() => expect(screen.getByText('row note')).toBeTruthy())

    fireEvent.click(screen.getByRole('button', { name: 'Delete entry' }))
    await waitFor(() =>
      expect(mockApi.deleteMultiRowEntry).toHaveBeenCalledWith(
        'client_notes',
        5,
        77
      )
    )
    await waitFor(() => expect(screen.getByText('No entries.')).toBeTruthy())
  })

  it('shows an error alert when deleting fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    mockApi.deleteSingleRowEntry.mockRejectedValue({
      response: { data: { defaultUserMessage: 'Cannot delete' } },
    })
    mockApi.fetchDatatableResultSet.mockResolvedValue({
      columnHeaders: singleHeaders,
      data: [{ row: [5, 'locked'] }],
    })

    render(<EntityDatatableTab entityId={5} datatableName="client_extra" />)
    await waitFor(() => expect(screen.getByText('locked')).toBeTruthy())

    fireEvent.click(screen.getByRole('button', { name: 'Delete entry' }))
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe('Cannot delete')
    )
  })

  it('opens the dialog to create and update entries', async () => {
    mockApi.createEntry.mockResolvedValue(undefined)
    mockApi.updateSingleRowEntry.mockResolvedValue(undefined)
    mockApi.fetchDatatableResultSet
      .mockResolvedValueOnce({
        columnHeaders: singleHeaders,
        data: [],
      })
      .mockResolvedValueOnce({
        columnHeaders: singleHeaders,
        data: [{ row: [5, 'saved'] }],
      })
      .mockResolvedValueOnce({
        columnHeaders: singleHeaders,
        data: [{ row: [5, 'saved'] }],
      })

    render(<EntityDatatableTab entityId={5} datatableName="client_extra" />)
    await waitFor(() => expect(screen.getByText('No entry yet.')).toBeTruthy())

    fireEvent.click(screen.getByRole('button', { name: 'Add entry' }))
    expect(screen.getByTestId('entry-dialog')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Mock Submit' }))

    await waitFor(() =>
      expect(mockApi.createEntry).toHaveBeenCalledWith('client_extra', 5, {
        note: 'saved',
      })
    )
    await waitFor(() => expect(screen.getByText('saved')).toBeTruthy())

    fireEvent.click(screen.getByRole('button', { name: 'Edit entry' }))
    fireEvent.click(screen.getByRole('button', { name: 'Mock Submit' }))

    await waitFor(() =>
      expect(mockApi.updateSingleRowEntry).toHaveBeenCalledWith(
        'client_extra',
        5,
        { note: 'saved' }
      )
    )
  })

  it('edits the second row of a multi-row table using that row id', async () => {
    mockApi.updateMultiRowEntry.mockResolvedValue(undefined)
    mockApi.fetchDatatableResultSet
      .mockResolvedValueOnce({
        columnHeaders: multiHeaders,
        data: [{ row: [101, 5, 'First'] }, { row: [102, 5, 'Second'] }],
      })
      .mockResolvedValueOnce({
        columnHeaders: multiHeaders,
        data: [{ row: [101, 5, 'First'] }, { row: [102, 5, 'saved'] }],
      })

    render(<EntityDatatableTab entityId={5} datatableName="client_notes" />)
    await waitFor(() => expect(screen.getByText('Second')).toBeTruthy())

    const editButtons = screen.getAllByRole('button', { name: 'Edit entry' })
    fireEvent.click(editButtons[1])
    expect(screen.getByTestId('entry-dialog')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Mock Submit' }))

    await waitFor(() =>
      expect(mockApi.updateMultiRowEntry).toHaveBeenCalledWith(
        'client_notes',
        5,
        102,
        { note: 'saved' }
      )
    )
    expect(mockApi.createEntry).not.toHaveBeenCalled()
    expect(mockApi.updateSingleRowEntry).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.getByText('saved')).toBeTruthy())
  })

  it('calls createEntry and not an update when adding an entry to a multi-row table', async () => {
    mockApi.createEntry.mockResolvedValue(undefined)
    mockApi.fetchDatatableResultSet
      .mockResolvedValueOnce({
        columnHeaders: multiHeaders,
        data: [{ row: [101, 5, 'First'] }],
      })
      .mockResolvedValueOnce({
        columnHeaders: multiHeaders,
        data: [{ row: [101, 5, 'First'] }, { row: [102, 5, 'saved'] }],
      })

    render(<EntityDatatableTab entityId={5} datatableName="client_notes" />)
    await waitFor(() => expect(screen.getByText('First')).toBeTruthy())

    fireEvent.click(screen.getByRole('button', { name: 'Add entry' }))
    expect(screen.getByTestId('entry-dialog')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Mock Submit' }))

    await waitFor(() =>
      expect(mockApi.createEntry).toHaveBeenCalledWith('client_notes', 5, {
        note: 'saved',
      })
    )
    expect(mockApi.updateMultiRowEntry).not.toHaveBeenCalled()
    expect(mockApi.updateSingleRowEntry).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.getByText('saved')).toBeTruthy())
  })
})
