/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import { holdsExactly } from '../config/exactNumber'

describe('holdsExactly', () => {
  it.each([
    '0',
    '0.00',
    '-0.5',
    '.5',
    '007',
    '10.50',
    '1000000',
    '0.0000001',
    '1e3',
    '1.5E-7',
    '1e21',
    '999999999.999999',
    '9999999999999',
    '9000000000000.5',
  ])('holds %s', text => {
    expect(holdsExactly(text)).toBe(true)
  })

  it.each([
    '9000000000000.9999',
    '9000000000000.999',
    '-9000000000000.9999',
    '99999999999.999999',
    '9007199254740993',
    '0.12345678901234567890',
  ])('would change %s', text => {
    expect(holdsExactly(text)).toBe(false)
  })
})
