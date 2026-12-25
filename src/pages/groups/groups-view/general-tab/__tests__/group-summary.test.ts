/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import { readGroupSummary } from '../group-summary'

describe('readGroupSummary', () => {
  it('reads camel case and lower case columns the same way', () => {
    expect(readGroupSummary([{ activeClients: 5 }])).toEqual({
      activeclients: 5,
    })
    expect(readGroupSummary([{ activeclients: 5 }])).toEqual({
      activeclients: 5,
    })
  })

  it('gives no counts when the report sends no rows', () => {
    expect(readGroupSummary([])).toEqual({})
    expect(readGroupSummary(undefined)).toEqual({})
    expect(readGroupSummary({ data: [] })).toEqual({})
  })
})
