/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'

const mockApi = vi.hoisted(() => ({
  getDatatables: vi.fn(),
  getDatatable1: vi.fn(),
  createDatatableEntry: vi.fn(),
  updateDatatableEntryOnetoOne: vi.fn(),
  updateDatatableEntryOneToMany: vi.fn(),
  deleteDatatableEntries: vi.fn(),
  deleteDatatableEntry: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  DataTablesApi: class {
    getDatatables = mockApi.getDatatables
    getDatatable1 = mockApi.getDatatable1
    createDatatableEntry = mockApi.createDatatableEntry
    updateDatatableEntryOnetoOne = mockApi.updateDatatableEntryOnetoOne
    updateDatatableEntryOneToMany = mockApi.updateDatatableEntryOneToMany
    deleteDatatableEntries = mockApi.deleteDatatableEntries
    deleteDatatableEntry = mockApi.deleteDatatableEntry
  },
}))

vi.mock('@/lib/fineract-openapi', () => ({
  getConfiguration: () => ({}),
}))

import {
  codeValuesOf,
  createEntry,
  datatableErrorMessage,
  deleteMultiRowEntry,
  deleteSingleRowEntry,
  editableColumns,
  fetchDatatableResultSet,
  fetchDatatablesFor,
  formatDatatableLabel,
  isMultiRowResultSet,
  isSystemColumn,
  toEntries,
  updateMultiRowEntry,
  updateSingleRowEntry,
} from '../datatables-api'

afterEach(() => vi.clearAllMocks())

describe('fetchDatatablesFor', () => {
  it('returns registered tables for an application table', async () => {
    const tables = [{ registeredTableName: 'client_extra' }]
    mockApi.getDatatables.mockResolvedValue({ data: tables })

    await expect(fetchDatatablesFor('m_client')).resolves.toEqual(tables)
    expect(mockApi.getDatatables).toHaveBeenCalledWith('m_client')
  })

  it('returns an empty list when response data is missing', async () => {
    mockApi.getDatatables.mockResolvedValue({ data: undefined })
    await expect(fetchDatatablesFor('m_loan')).resolves.toEqual([])
  })
})

describe('fetchDatatableResultSet', () => {
  it('passes genericResultSet=true and optional order', async () => {
    const body = {
      columnHeaders: [{ columnName: 'notes' }],
      data: [{ row: ['hello'] }],
    }
    mockApi.getDatatable1.mockResolvedValue({ data: body })

    await expect(
      fetchDatatableResultSet('client_extra', 42, 'notes ASC')
    ).resolves.toEqual(body)
    expect(mockApi.getDatatable1).toHaveBeenCalledWith(
      'client_extra',
      42,
      'notes ASC',
      { params: { genericResultSet: true } }
    )
  })

  it('defaults missing columnHeaders and data to empty arrays', async () => {
    mockApi.getDatatable1.mockResolvedValue({ data: {} })
    await expect(fetchDatatableResultSet('empty_table', 7)).resolves.toEqual({
      columnHeaders: [],
      data: [],
    })
  })
})

describe('isMultiRowResultSet', () => {
  it('detects an id column regardless of position', () => {
    expect(
      isMultiRowResultSet([{ columnName: 'client_id' }, { columnName: 'id' }])
    ).toBe(true)
    expect(isMultiRowResultSet([{ columnName: 'id' }])).toBe(true)
  })

  it('returns false when no id column exists', () => {
    expect(
      isMultiRowResultSet([
        { columnName: 'client_id' },
        { columnName: 'external_ref_id' },
      ])
    ).toBe(false)
    expect(isMultiRowResultSet([])).toBe(false)
  })
})

describe('toEntries', () => {
  it('zips column headers with each row', () => {
    const result = toEntries({
      columnHeaders: [
        { columnName: 'id' },
        { columnName: 'name' },
        { columnName: '' },
        { columnName: 'missing' },
      ],
      data: [{ row: [10, 'Alice', 'ignored'] }],
    })

    expect(result).toEqual([{ id: 10, name: 'Alice', missing: undefined }])
  })

  it('returns an empty list for empty data', () => {
    expect(
      toEntries({ columnHeaders: [{ columnName: 'a' }], data: [] })
    ).toEqual([])
  })
})

describe('isSystemColumn and editableColumns', () => {
  it.each([
    'id',
    'created_at',
    'updated_at',
    'client_id',
    'savings_account_id',
    'savings_transaction_id',
    'loan_id',
    'wc_loan_id',
    'group_id',
    'center_id',
    'office_id',
    'product_loan_id',
    'wc_product_loan_id',
    'savings_product_id',
    'share_product_id',
  ])('treats %s as a system column', columnName => {
    expect(isSystemColumn(columnName)).toBe(true)
  })

  it('keeps user columns including those ending in _id', () => {
    expect(isSystemColumn('external_ref_id')).toBe(false)
    expect(isSystemColumn('notes')).toBe(false)
    expect(isSystemColumn(undefined)).toBe(false)
    expect(isSystemColumn('')).toBe(false)
  })

  it('filters system columns out of editableColumns', () => {
    const headers = [
      { columnName: 'id' },
      { columnName: 'client_id' },
      { columnName: 'external_ref_id' },
      { columnName: 'notes' },
      { columnName: 'created_at' },
      { columnName: 'updated_at' },
    ]
    expect(editableColumns(headers)).toEqual([
      { columnName: 'external_ref_id' },
      { columnName: 'notes' },
    ])
  })
})

describe('formatDatatableLabel', () => {
  it('converts snake_case and extra whitespace into title case', () => {
    expect(formatDatatableLabel('client_json_demo')).toBe('Client Json Demo')
    expect(formatDatatableLabel('  loan__extra   info  ')).toBe(
      'Loan Extra Info'
    )
    expect(formatDatatableLabel(undefined)).toBe('')
    expect(formatDatatableLabel('')).toBe('')
  })
})

describe('codeValuesOf', () => {
  it('returns columnValues when present and empty array otherwise', () => {
    const values = [{ id: 1, value: 'Yes' }]
    expect(codeValuesOf({ columnValues: values as never })).toEqual(values)
    expect(codeValuesOf({})).toEqual([])
  })
})

describe('write API wrappers', () => {
  const payload = { notes: 'updated', amount: 100 }

  it('createEntry calls createDatatableEntry with JSON string body', async () => {
    mockApi.createDatatableEntry.mockResolvedValue({})
    await createEntry('my_table', 12, payload)
    expect(mockApi.createDatatableEntry).toHaveBeenCalledWith(
      'my_table',
      12,
      JSON.stringify(payload)
    )
  })

  it('updateSingleRowEntry calls updateDatatableEntryOnetoOne with JSON string body', async () => {
    mockApi.updateDatatableEntryOnetoOne.mockResolvedValue({})
    await updateSingleRowEntry('my_table', 12, payload)
    expect(mockApi.updateDatatableEntryOnetoOne).toHaveBeenCalledWith(
      'my_table',
      12,
      JSON.stringify(payload)
    )
  })

  it('updateMultiRowEntry calls updateDatatableEntryOneToMany with entryId and JSON string body', async () => {
    mockApi.updateDatatableEntryOneToMany.mockResolvedValue({})
    await updateMultiRowEntry('my_table', 12, 99, payload)
    expect(mockApi.updateDatatableEntryOneToMany).toHaveBeenCalledWith(
      'my_table',
      12,
      99,
      JSON.stringify(payload)
    )
  })

  it('deleteSingleRowEntry calls deleteDatatableEntries', async () => {
    mockApi.deleteDatatableEntries.mockResolvedValue({})
    await deleteSingleRowEntry('my_table', 12)
    expect(mockApi.deleteDatatableEntries).toHaveBeenCalledWith('my_table', 12)
  })

  it('deleteMultiRowEntry calls deleteDatatableEntry with entryId', async () => {
    mockApi.deleteDatatableEntry.mockResolvedValue({})
    await deleteMultiRowEntry('my_table', 12, 99)
    expect(mockApi.deleteDatatableEntry).toHaveBeenCalledWith(
      'my_table',
      12,
      99
    )
  })
})

describe('datatableErrorMessage', () => {
  it('prefers the first field error defaultUserMessage', () => {
    const error = {
      response: {
        data: {
          errors: [{ defaultUserMessage: 'Field is invalid' }],
          defaultUserMessage: 'General failure',
          developerMessage: 'Dev message',
        },
      },
    }
    expect(datatableErrorMessage(error)).toBe('Field is invalid')
  })

  it('falls back to defaultUserMessage then developerMessage', () => {
    expect(
      datatableErrorMessage({
        response: {
          data: {
            defaultUserMessage: 'General failure',
            developerMessage: 'Dev message',
          },
        },
      })
    ).toBe('General failure')

    expect(
      datatableErrorMessage({
        response: { data: { developerMessage: 'Dev message' } },
      })
    ).toBe('Dev message')
  })

  it('returns null when no message is available', () => {
    expect(datatableErrorMessage({})).toBeNull()
    expect(datatableErrorMessage(null)).toBeNull()
    expect(datatableErrorMessage(new Error('network'))).toBeNull()
  })
})
