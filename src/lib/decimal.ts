/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * Exact base-10 decimal represented as `units × 10^(-scale)` with a BigInt mantissa.
 * Avoids IEEE-754 floating-point rounding in financial displays and threshold checks.
 */
export interface Decimal {
  units: bigint
  scale: number
}

const DECIMAL_PATTERN = /^([+-])?(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/
const MAX_SHIFT = 100

/** Parses a number or decimal string into an exact {@link Decimal}, or `null` when invalid. */
export function toDecimal(
  value: number | string | null | undefined
): Decimal | null {
  if (value === null || value === undefined || value === '') {
    return null
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    return null
  }
  const match = DECIMAL_PATTERN.exec(String(value).trim())
  if (!match) {
    return null
  }
  const negative = match[1] === '-'
  const whole = match[2]
  const fraction = match[3] ?? ''
  const exponent = Number(match[4] ?? 0)
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > MAX_SHIFT) {
    return null
  }

  let units = BigInt(whole + fraction)
  let scale = fraction.length - exponent
  if (scale < 0) {
    if (-scale > MAX_SHIFT) return null
    units *= 10n ** BigInt(-scale)
    scale = 0
  }
  if (units === 0n) {
    return { units: 0n, scale: 0 }
  }
  return { units: negative ? -units : units, scale }
}

function align(a: Decimal, b: Decimal): [bigint, bigint, number] {
  if (a.scale === b.scale) {
    return [a.units, b.units, a.scale]
  }
  if (a.scale > b.scale) {
    return [a.units, b.units * 10n ** BigInt(a.scale - b.scale), a.scale]
  }
  return [a.units * 10n ** BigInt(b.scale - a.scale), b.units, b.scale]
}

export function addDecimal(a: Decimal, b: Decimal): Decimal {
  const [au, bu, scale] = align(a, b)
  return { units: au + bu, scale }
}

export function subtractDecimal(a: Decimal, b: Decimal): Decimal {
  const [au, bu, scale] = align(a, b)
  return { units: au - bu, scale }
}

export function compareDecimal(a: Decimal, b: Decimal): -1 | 0 | 1 {
  const [au, bu] = align(a, b)
  if (au === bu) return 0
  return au < bu ? -1 : 1
}

export function absDecimal(value: Decimal): Decimal {
  return value.units < 0n ? { units: -value.units, scale: value.scale } : value
}

export function negateDecimal(value: Decimal): Decimal {
  return value.units === 0n
    ? value
    : { units: -value.units, scale: value.scale }
}

export function isZeroDecimal(value: Decimal): boolean {
  return value.units === 0n
}

export function isNegativeDecimal(value: Decimal): boolean {
  return value.units < 0n
}

export function decimalToString(value: Decimal): string {
  const negative = value.units < 0n
  const digits = (negative ? -value.units : value.units).toString()
  if (value.scale === 0) {
    return negative ? `-${digits}` : digits
  }
  const padded = digits.padStart(value.scale + 1, '0')
  const whole = padded.slice(0, -value.scale)
  const fraction = padded.slice(-value.scale)
  return `${negative ? '-' : ''}${whole}.${fraction}`
}

/**
 * Exact `floor((part / total) * 100)` as a BigInt without floating-point rounding.
 * Returns `null` when `total <= 0`, and clamps negative ratios to `0n`.
 */
export function floorPercent(part: Decimal, total: Decimal): bigint | null {
  if (total.units <= 0n) {
    return null
  }
  if (part.units <= 0n) {
    return 0n
  }
  const [pu, tu] = align(part, total)
  return (pu * 100n) / tu
}

/**
 * Exact cross-multiplied comparison checking `part / total >= percent / 100`.
 * Returns `false` when `total <= 0`.
 */
export function atLeastPercent(
  part: Decimal,
  total: Decimal,
  percent: Decimal
): boolean {
  if (total.units <= 0n) {
    return false
  }
  const [pu, tu] = align(part, total)
  const left = pu * 100n * 10n ** BigInt(percent.scale)
  const right = tu * percent.units
  return left >= right
}
