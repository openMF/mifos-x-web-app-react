/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import type { RunReportsResponse } from '@/fineract-api'
import {
  buildQuery,
  canRun,
  chartPoints,
  csvRows,
  dependentNames,
  endBeforeStart,
  formatCell,
  parseOptions,
  parseParameters,
  visibleParameters,
} from '../run-report'

const response = (
  columns: [name: string, type: string][],
  ...rows: unknown[][]
) =>
  ({
    columnHeaders: columns.map(([columnName, columnDisplayType]) => ({
      columnName,
      columnDisplayType,
    })),
    data: rows.map(row => ({ row })),
  }) as RunReportsResponse

/** Rows as Fineract's FullParameterList report sends them */
const OFFICE = [
  'OfficeIdSelectOne',
  'officeId',
  'Office',
  'select',
  'number',
  '0',
  'Y',
  null,
  null,
]
const OFFICER = [
  'loanOfficerIdSelectAll',
  'loanOfficerId',
  'Loan Officer',
  'select',
  'number',
  '0',
  null,
  'Y',
  'OfficeIdSelectOne',
]
const START = [
  'startDateSelect',
  'startDate',
  'startdate',
  'date',
  'date',
  'today',
  null,
  null,
  null,
]
const END = [
  'endDateSelect',
  'endDate',
  'enddate',
  'date',
  'date',
  'today',
  null,
  null,
  null,
]
const HIDDEN = [
  'reportTypeDefault',
  'reportType',
  'type',
  'none',
  'string',
  'summary',
  null,
  null,
  null,
]

const fields = (...rows: unknown[][]) => parseParameters(response([], ...rows))

describe('parseParameters', () => {
  it('reads the name the report query needs', () => {
    expect(fields(OFFICE, OFFICER)).toEqual([
      {
        name: 'OfficeIdSelectOne',
        label: 'Office',
        displayType: 'select',
        defaultValue: '0',
        selectAll: false,
        parentName: undefined,
        inputName: 'R_officeId',
      },
      {
        name: 'loanOfficerIdSelectAll',
        label: 'Loan Officer',
        displayType: 'select',
        defaultValue: '0',
        selectAll: true,
        parentName: 'OfficeIdSelectOne',
        inputName: 'R_loanOfficerId',
      },
    ])
  })

  it('shows a field whose parent is not part of the report', () => {
    expect(visibleParameters(fields(OFFICER), {})).toHaveLength(1)
  })

  it('reads a report with no fields', () => {
    expect(parseParameters({})).toEqual([])
  })
})

describe('parseOptions', () => {
  it('drops the dots that indent child offices', () => {
    expect(
      parseOptions(response([], [1, 'Head Office'], [2, '....Dubai Branch']))
    ).toEqual([
      { id: '1', name: 'Head Office' },
      { id: '2', name: 'Dubai Branch' },
    ])
  })
})

describe('fields that depend on another', () => {
  it('waits for the parent and never shows a hidden field', () => {
    const list = fields(OFFICE, OFFICER, HIDDEN)
    const names = (values: Record<string, string>) =>
      visibleParameters(list, values).map(p => p.label)
    expect(names({})).toEqual(['Office'])
    expect(names({ OfficeIdSelectOne: '1' })).toEqual([
      'Office',
      'Loan Officer',
    ])
  })

  it('finds them at any depth, also when two fields point at each other', () => {
    const field = (name: string, parent: string) => [
      name,
      name,
      name,
      'select',
      '',
      '',
      '',
      '',
      parent,
    ]
    const chain = fields(field('a', ''), field('b', 'a'), field('c', 'b'))
    expect([...dependentNames(chain, 'a')]).toEqual(['b', 'c'])
    const loop = fields(field('a', 'b'), field('b', 'a'))
    expect([...dependentNames(loop, 'a')].sort()).toEqual(['a', 'b'])
  })
})

describe('canRun', () => {
  const list = fields(OFFICE, OFFICER, START, END)
  const filled = {
    OfficeIdSelectOne: '1',
    loanOfficerIdSelectAll: '-1',
    startDateSelect: '2026-12-01',
    endDateSelect: '2026-12-31',
  }

  it('needs every field that is shown', () => {
    expect(canRun(list, {})).toBe(false)
    expect(canRun(list, { ...filled, loanOfficerIdSelectAll: '' })).toBe(false)
    expect(canRun(list, { ...filled, endDateSelect: '  ' })).toBe(false)
    expect(canRun(list, filled)).toBe(true)
  })

  it('refuses an end date before the start date, and allows one day', () => {
    const wrong = { ...filled, endDateSelect: '2026-11-30' }
    expect(endBeforeStart(list, wrong)).toBe('endDateSelect')
    expect(canRun(list, wrong)).toBe(false)
    expect(canRun(list, { ...filled, endDateSelect: '2026-12-01' })).toBe(true)
  })

  it('allows a report that has no fields', () => {
    expect(canRun([], {})).toBe(true)
  })
})

describe('buildQuery', () => {
  it('sends each value under its R_ name, with the date format', () => {
    expect(
      buildQuery(
        fields(OFFICE, START, HIDDEN),
        { OfficeIdSelectOne: '1', startDateSelect: '2026-12-01' },
        'es-ES'
      )
    ).toEqual({
      R_officeId: '1',
      R_startDate: '2026-12-01',
      R_reportType: 'summary',
      dateFormat: 'yyyy-MM-dd',
      locale: 'es',
    })
  })

  it('leaves the date format out when no field is a date', () => {
    expect(
      buildQuery(fields(OFFICE), { OfficeIdSelectOne: '1' }, 'en-US')
    ).toEqual({ R_officeId: '1' })
  })
})

describe('formatCell', () => {
  it.each([
    [1234.5, 'DECIMAL', 2, 'en-US', '1,234.50'],
    [1234.5, 'DECIMAL', 0, 'en-US', '1,235'],
    [1234.5, 'DECIMAL', 2, 'it-IT', '1234,50'],
    [null, 'DECIMAL', 2, 'en-US', ''],
    [42, 'INTEGER', 2, 'en-US', '42'],
    [0, 'INTEGER', 2, 'en-US', '0'],
    [[2026, 12, 1], 'DATE', 2, 'en-US', '2026-12-01'],
    [[2026, 12, 1, 9, 5], 'DATETIME', 2, 'en-US', '2026-12-01 09:05'],
    ['000000012', 'STRING', 2, 'en-US', '000000012'],
    [undefined, 'STRING', 2, 'en-US', ''],
  ])(
    'shows %j (%s, %i decimals, %s) as %j',
    (value, type, decimals, lng, out) => {
      expect(formatCell(value, type, decimals, lng)).toBe(out)
    }
  )
})

describe('csvRows', () => {
  it('keeps every decimal and writes dates as dates', () => {
    expect(
      csvRows(
        response(
          [
            ['Name', 'STRING'],
            ['Amount', 'DECIMAL'],
            ['Date', 'DATE'],
          ],
          ['Asha', 10.123456, [2026, 1, 2]],
          ['Ravi', null, null]
        )
      )
    ).toEqual([
      ['Asha', '10.123456', '2026-01-02'],
      ['Ravi', '', ''],
    ])
  })
})

describe('chartPoints', () => {
  it('reads a label and a value per row', () => {
    expect(
      chartPoints(
        response(
          [
            ['Product', 'STRING'],
            ['Loans', 'INTEGER'],
          ],
          ['Farm', 3],
          ['Home', null]
        )
      )
    ).toEqual([
      { label: 'Farm', value: 3 },
      { label: 'Home', value: 0 },
    ])
  })

  it.each(['count', 'lcount'])('reads a trend that starts with %s', name => {
    expect(
      chartPoints(
        response(
          [
            [name, 'INTEGER'],
            ['Weeks', 'INTEGER'],
          ],
          [7, 52]
        )
      )
    ).toEqual([{ label: '52', value: 7 }])
  })

  it('reads one row with an amount per column', () => {
    expect(
      chartPoints(
        response(
          [
            ['AmountPaid', 'DECIMAL'],
            ['AmountDue', 'DECIMAL'],
          ],
          [120, 80]
        )
      )
    ).toEqual([
      { label: 'AmountPaid', value: 120 },
      { label: 'AmountDue', value: 80 },
    ])
  })

  it('gives nothing when no column holds numbers', () => {
    expect(
      chartPoints(
        response(
          [
            ['Name', 'STRING'],
            ['City', 'STRING'],
          ],
          ['Asha', 'Pune']
        )
      )
    ).toEqual([])
    expect(chartPoints({})).toEqual([])
  })
})
