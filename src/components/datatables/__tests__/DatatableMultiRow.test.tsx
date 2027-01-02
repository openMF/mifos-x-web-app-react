/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import {
  ResultsetColumnHeaderDataColumnDisplayTypeEnum as DisplayType,
  ResultsetColumnHeaderDataColumnTypeEnum as ColumnType,
  type ResultsetColumnHeaderData,
} from '@/fineract-api'

vi.mock('../DatatableCell', () => ({
  default: ({
    header,
    value,
    compact,
  }: {
    header: ResultsetColumnHeaderData
    value: unknown
    compact?: boolean
  }) => (
    <span
      data-testid={`cell-${header.columnName}`}
      data-compact={String(Boolean(compact))}
    >
      {String(value ?? '')}
    </span>
  ),
}))

vi.mock('@/components/custom/json/JsonTreeView', () => ({
  default: ({ raw, label }: { raw: string | null; label?: string }) => (
    <div data-testid="json-tree" data-label={label}>
      {raw}
    </div>
  ),
}))

import DatatableMultiRow from '../DatatableMultiRow'

const headers: ResultsetColumnHeaderData[] = [
  { columnName: 'id', columnDisplayType: DisplayType.Integer },
  { columnName: 'client_id', columnDisplayType: DisplayType.Integer },
  { columnName: 'created_at', columnDisplayType: DisplayType.Datetime },
  { columnName: 'updated_at', columnDisplayType: DisplayType.Datetime },
  { columnName: 'note_text', columnDisplayType: DisplayType.String },
  {
    columnName: 'payload',
    columnType: ColumnType.Json,
    columnDisplayType: DisplayType.Text,
  },
]

describe('DatatableMultiRow', () => {
  it('shows the empty state and Add button when there are no entries', () => {
    const onAdd = vi.fn()
    render(
      <DatatableMultiRow
        columnHeaders={headers}
        entries={[]}
        onAdd={onAdd}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    )

    expect(screen.getByText('No entries.')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Add entry' }))
    expect(onAdd).toHaveBeenCalledTimes(1)
  })

  it('hides system columns and renders compact cells for each entry', () => {
    const entries = [
      {
        id: 1,
        client_id: 9,
        created_at: '2026-01-01',
        updated_at: '2026-01-02',
        note_text: 'First note',
        payload: '{"a":1}',
      },
      {
        id: 2,
        client_id: 9,
        created_at: '2026-01-03',
        updated_at: '2026-01-04',
        note_text: 'Second note',
        payload: null,
      },
    ]

    render(
      <DatatableMultiRow
        columnHeaders={headers}
        entries={entries}
        onAdd={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    )

    expect(screen.queryByRole('columnheader', { name: 'Id' })).toBeNull()
    expect(screen.queryByRole('columnheader', { name: 'Client Id' })).toBeNull()
    expect(
      screen.queryByRole('columnheader', { name: 'Created At' })
    ).toBeNull()
    expect(
      screen.queryByRole('columnheader', { name: 'Updated At' })
    ).toBeNull()

    expect(screen.getByRole('columnheader', { name: 'Note Text' })).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Payload' })).toBeTruthy()

    const noteCells = screen.getAllByTestId('cell-note_text')
    expect(noteCells.map(el => el.textContent)).toEqual([
      'First note',
      'Second note',
    ])
    expect(noteCells[0].getAttribute('data-compact')).toBe('true')
    expect(screen.getByText('—')).toBeTruthy()
  })

  it('opens a popover with JsonTreeView for JSON summaries', () => {
    render(
      <DatatableMultiRow
        columnHeaders={headers}
        entries={[{ id: 1, note_text: 'Row', payload: '{"a": 1}' }]}
        onAdd={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    )

    const summaryBtn = screen.getByRole('button', { name: '{"a":1}' })
    fireEvent.click(summaryBtn)
    const tree = screen.getByTestId('json-tree')
    expect(tree.textContent).toBe('{"a": 1}')
    expect(tree.getAttribute('data-label')).toBe('Payload')
  })

  it('invokes onEdit and onDelete with the clicked row entry', () => {
    const first = { id: 1, note_text: 'Alpha', payload: null }
    const second = { id: 2, note_text: 'Beta', payload: null }
    const onEdit = vi.fn()
    const onDelete = vi.fn()

    render(
      <DatatableMultiRow
        columnHeaders={headers}
        entries={[first, second]}
        onAdd={vi.fn()}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    )

    fireEvent.click(screen.getAllByRole('button', { name: 'Edit entry' })[1])
    expect(onEdit).toHaveBeenCalledWith(second)

    fireEvent.click(screen.getAllByRole('button', { name: 'Delete entry' })[0])
    expect(onDelete).toHaveBeenCalledWith(first)
  })
})
