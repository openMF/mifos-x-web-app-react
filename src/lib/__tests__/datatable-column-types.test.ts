/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'

import { DATATABLE_COLUMN_TYPES } from '../datatable-column-types'

describe('DATATABLE_COLUMN_TYPES', () => {
  it('lists every supported column type with unique values and label keys', () => {
    const values = DATATABLE_COLUMN_TYPES.map(option => option.value)
    expect(values).toEqual([
      'Boolean',
      'Date',
      'Datetime',
      'Decimal',
      'Dropdown',
      'Json',
      'Number',
      'String',
      'Text',
    ])
    expect(new Set(values).size).toBe(values.length)
    for (const option of DATATABLE_COLUMN_TYPES) {
      expect(option.labelKey).toMatch(/^columnTypes\./)
    }
  })

  it('flags only String as taking a length', () => {
    const withLength = DATATABLE_COLUMN_TYPES.filter(o => o.hasLength).map(
      o => o.value
    )
    expect(withLength).toEqual(['String'])
  })

  it('flags only Dropdown as taking a code', () => {
    const withCode = DATATABLE_COLUMN_TYPES.filter(o => o.hasCode).map(
      o => o.value
    )
    expect(withCode).toEqual(['Dropdown'])
  })

  it('does not attach length or code to Json', () => {
    const json = DATATABLE_COLUMN_TYPES.find(o => o.value === 'Json')
    expect(json?.hasLength).toBeFalsy()
    expect(json?.hasCode).toBeFalsy()
  })
})
