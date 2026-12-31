/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import {
  COUNTRY_CALLING_CODES,
  composeMobileNumber,
  dialCodeForIsoCode,
  stripTrunkPrefix,
} from '../country-calling-codes'

describe('COUNTRY_CALLING_CODES', () => {
  it('lists each country once', () => {
    const isoCodes = COUNTRY_CALLING_CODES.map(code => code.isoCode)
    expect(new Set(isoCodes).size).toBe(isoCodes.length)
  })

  it('finds the dialing code by ISO code', () => {
    expect(dialCodeForIsoCode('IN')).toBe('+91')
    expect(dialCodeForIsoCode('XX')).toBe('')
    expect(dialCodeForIsoCode(undefined)).toBe('')
  })
})

describe('composeMobileNumber', () => {
  it('adds the dialing code and drops the national trunk prefix', () => {
    expect(composeMobileNumber('IN', '09876543210')).toBe('+919876543210')
    expect(composeMobileNumber('GB', '07700900123')).toBe('+447700900123')
  })

  it('drops the trunk prefix of every country that has one', () => {
    expect(composeMobileNumber('NL', '0612345678')).toBe('+31612345678')
    expect(composeMobileNumber('KE', '0712345678')).toBe('+254712345678')
    // Belarus writes a mobile number as 8 029 ..., dropping both digits
    expect(composeMobileNumber('BY', '80291234567')).toBe('+375291234567')
    expect(composeMobileNumber('LT', '861234567')).toBe('+37061234567')
    expect(composeMobileNumber('HU', '06201234567')).toBe('+36201234567')
    expect(composeMobileNumber('US', '12025550123')).toBe('+12025550123')
  })

  it('drops a Brazilian carrier code along with the trunk prefix', () => {
    // 0 + carrier 21 + 11 98765-4321, as libphonenumber parses it
    expect(composeMobileNumber('BR', '02111987654321')).toBe('+5511987654321')
    expect(composeMobileNumber('BR', '902111987654321')).toBe('+5511987654321')
    // 0 + area code 21 + 9 digits: no carrier code, only the 0 goes
    expect(composeMobileNumber('BR', '021987654321')).toBe('+5521987654321')
    expect(composeMobileNumber('BR', '11987654321')).toBe('+5511987654321')
  })

  it('keeps a number of a country with no trunk prefix as typed', () => {
    expect(composeMobileNumber('ES', '612345678')).toBe('+34612345678')
    // An Italian number keeps its leading 0 after the dialing code
    expect(composeMobileNumber('IT', '0612345678')).toBe('+390612345678')
    // Mexico has had no trunk prefix since 2019
    expect(composeMobileNumber('MX', '5512345678')).toBe('+525512345678')
  })

  it('leaves the number alone with no country or a leading +', () => {
    expect(composeMobileNumber(undefined, ' 9876543210 ')).toBe('9876543210')
    expect(composeMobileNumber('IN', '+254700000000')).toBe('+254700000000')
  })

  it('sends nothing for an empty number', () => {
    expect(composeMobileNumber('IN', '  ')).toBe('')
    expect(composeMobileNumber('IN', undefined)).toBe('')
  })
})

describe('stripTrunkPrefix', () => {
  it('drops the longest matching prefix, whatever the order', () => {
    expect(stripTrunkPrefix('80291234567', ['80', '8', '0'])).toBe('291234567')
    expect(stripTrunkPrefix('80291234567', ['0', '8', '80'])).toBe('291234567')
    expect(stripTrunkPrefix('80291234567', ['8', '0', '80'])).toBe('291234567')
  })

  it('keeps a number that starts with none of them', () => {
    expect(stripTrunkPrefix('291234567', ['80', '8', '0'])).toBe('291234567')
    expect(stripTrunkPrefix('0612345678', undefined)).toBe('0612345678')
  })
})
