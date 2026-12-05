/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import {
  firstRepaymentDayOptions,
  isSemiMonthly,
  secondRepaymentDayOptions,
} from '../config/semiMonthly'

describe('semi-monthly repayment days', () => {
  it('recognises the semi-monthly frequency, as a number or a string', () => {
    expect(isSemiMonthly(6)).toBe(true)
    expect(isSemiMonthly('6')).toBe(true)
    expect(isSemiMonthly(2)).toBe(false)
    expect(isSemiMonthly(null)).toBe(false)
  })

  it('offers days 1 to 27 as the first day', () => {
    const days = firstRepaymentDayOptions()

    expect(days[0]).toBe(1)
    expect(days.at(-1)).toBe(27)
    expect(days).toHaveLength(27)
  })

  it('offers the days after the first one as the second day', () => {
    expect(secondRepaymentDayOptions(25)).toEqual([26, 27, 28, 29, 30, 31])
  })

  it('offers days 2 to 31 until a valid first day is set', () => {
    for (const first of [null, '', 0, 28, 'x']) {
      const days = secondRepaymentDayOptions(first)
      expect(days[0], String(first)).toBe(2)
      expect(days.at(-1)).toBe(31)
    }
  })
})
