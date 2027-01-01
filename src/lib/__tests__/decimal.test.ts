/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'
import {
  absDecimal,
  addDecimal,
  atLeastPercent,
  compareDecimal,
  decimalToString,
  floorPercent,
  isNegativeDecimal,
  isZeroDecimal,
  negateDecimal,
  subtractDecimal,
  toDecimal,
} from '../decimal'

describe('decimal utilities', () => {
  it('parses valid values and rejects invalid values', () => {
    expect(decimalToString(toDecimal('12.340')!)).toBe('12.340')
    expect(decimalToString(toDecimal(-5)!)).toBe('-5')
    expect(decimalToString(toDecimal('1.5e2')!)).toBe('150')
    expect(toDecimal(null)).toBeNull()
    expect(toDecimal('')).toBeNull()
    expect(toDecimal(Number.NaN)).toBeNull()
    expect(toDecimal(Number.POSITIVE_INFINITY)).toBeNull()
    expect(toDecimal('12.3.4')).toBeNull()
    expect(toDecimal('abc')).toBeNull()
  })

  it('adds and subtracts without floating-point drift', () => {
    const sum = addDecimal(toDecimal('0.1')!, toDecimal('0.2')!)
    expect(decimalToString(sum)).toBe('0.3')
    const diff = subtractDecimal(toDecimal('100.00')!, toDecimal('99.99')!)
    expect(decimalToString(diff)).toBe('0.01')
  })

  it('compares signs and normalizes zero', () => {
    expect(compareDecimal(toDecimal('1.5')!, toDecimal('1.50')!)).toBe(0)
    expect(compareDecimal(toDecimal('1.49')!, toDecimal('1.50')!)).toBe(-1)
    expect(compareDecimal(toDecimal('2')!, toDecimal('1.999999')!)).toBe(1)
    expect(isZeroDecimal(toDecimal('-0.00')!)).toBe(true)
    expect(isNegativeDecimal(toDecimal('-0.01')!)).toBe(true)
    expect(decimalToString(absDecimal(toDecimal('-4.2')!))).toBe('4.2')
    expect(decimalToString(negateDecimal(toDecimal('4.2')!))).toBe('-4.2')
  })

  it('computes exact floor percentages and threshold comparisons', () => {
    expect(floorPercent(toDecimal('79.99')!, toDecimal('100')!)).toBe(79n)
    expect(floorPercent(toDecimal('80.00')!, toDecimal('100')!)).toBe(80n)
    expect(
      floorPercent(toDecimal('9007199254740993')!, toDecimal('100')!)
    ).toBe(9007199254740993n)
    expect(floorPercent(toDecimal('10')!, toDecimal('0')!)).toBeNull()
    expect(floorPercent(toDecimal('-1')!, toDecimal('100')!)).toBe(0n)
    expect(
      atLeastPercent(toDecimal('70')!, toDecimal('100')!, toDecimal('70')!)
    ).toBe(true)
    expect(
      atLeastPercent(
        toDecimal('69.999999')!,
        toDecimal('100')!,
        toDecimal('70')!
      )
    ).toBe(false)
  })
})
