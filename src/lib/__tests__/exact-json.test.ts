/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'
import { parseExactJson } from '../exact-json'

describe('parseExactJson', () => {
  it('preserves high-precision decimals and unsafe integers as strings', () => {
    const raw =
      '{"id":42,"bigId":9007199254740993,"amount":2.350000000001,"note":"123.4500"}'
    const parsed = parseExactJson<{
      id: number
      bigId: string
      amount: string
      note: string
    }>(raw)
    expect(parsed.id).toBe(42)
    expect(parsed.bigId).toBe('9007199254740993')
    expect(parsed.amount).toBe('2.350000000001')
    expect(parsed.note).toBe('123.4500')
  })

  it('leaves scientific notation tokens exact as strings', () => {
    const parsed = parseExactJson<{ rate: string }>('{"rate":1.23e-12}')
    expect(parsed.rate).toBe('1.23e-12')
  })
})
