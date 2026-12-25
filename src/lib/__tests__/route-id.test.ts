/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'

import { routeId } from '../route-id'

describe('routeId', () => {
  it('reads an id written in plain digits', () => {
    expect(routeId('10')).toBe(10)
    expect(routeId('010')).toBe(10)
    expect(routeId('0')).toBe(0)
  })

  it('refuses every other way Number() would read a number', () => {
    for (const raw of [
      '1e1',
      '0x10',
      '0b10',
      ' 10',
      '10 ',
      '10.0',
      '+10',
      '-10',
      '1_0',
      'Infinity',
      '',
    ]) {
      expect(routeId(raw), raw).toBeUndefined()
    }
    expect(routeId(undefined)).toBeUndefined()
  })

  it('refuses an id too long for a number to hold exactly', () => {
    expect(routeId('9007199254740991')).toBe(9007199254740991)
    expect(routeId('9007199254740993')).toBeUndefined()
  })
})
