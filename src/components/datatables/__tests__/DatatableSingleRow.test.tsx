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
  }: {
    header: ResultsetColumnHeaderData
    value: unknown
  }) => (
    <span data-testid={`cell-${header.columnName}`}>{String(value ?? '')}</span>
  ),
}))

import DatatableSingleRow from '../DatatableSingleRow'

const headers: ResultsetColumnHeaderData[] = [
  { columnName: 'full_name', columnDisplayType: DisplayType.String },
  {
    columnName: 'metadata',
    columnType: ColumnType.Json,
    columnDisplayType: DisplayType.Text,
  },
]

describe('DatatableSingleRow', () => {
  it('shows the empty state and calls onAdd when there is no entry', () => {
    const onAdd = vi.fn()
    render(
      <DatatableSingleRow
        columnHeaders={headers}
        entry={undefined}
        onAdd={onAdd}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    )

    expect(screen.getByText('No entry yet.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Edit entry' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete entry' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Add entry' }))
    expect(onAdd).toHaveBeenCalledTimes(1)
  })

  it('renders formatted labels, cell values, and spans JSON columns full width', () => {
    render(
      <DatatableSingleRow
        columnHeaders={headers}
        entry={{ full_name: 'Alice', metadata: '{"k":"v"}' }}
        onAdd={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    )

    expect(screen.getByText('Full Name')).toBeTruthy()
    expect(screen.getByTestId('cell-full_name').textContent).toBe('Alice')
    expect(screen.getByText('Metadata')).toBeTruthy()
    expect(screen.getByTestId('cell-metadata').textContent).toBe('{"k":"v"}')

    const jsonRow = screen.getByText('Metadata').parentElement
    expect(jsonRow?.className).toContain('sm:col-span-2')
  })

  it('calls onEdit and onDelete when action buttons are clicked', () => {
    const onEdit = vi.fn()
    const onDelete = vi.fn()
    render(
      <DatatableSingleRow
        columnHeaders={headers}
        entry={{ full_name: 'Alice', metadata: '{}' }}
        onAdd={vi.fn()}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Edit entry' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete entry' }))
    expect(onEdit).toHaveBeenCalledTimes(1)
    expect(onDelete).toHaveBeenCalledTimes(1)
  })
})
