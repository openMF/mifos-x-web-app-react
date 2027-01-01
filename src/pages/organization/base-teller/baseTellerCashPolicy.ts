/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  type Decimal,
  atLeastPercent,
  compareDecimal,
  floorPercent,
  toDecimal,
} from '@/lib/decimal'

/** Display thresholds for teller cash-limit indicators (WEB-1484 defaults). */
export interface TellerCashThresholds {
  barWarning: number
  barDanger: number
  alertNear: number
  alertExceeded: number
}

export const DEFAULT_TELLER_CASH_THRESHOLDS: Readonly<TellerCashThresholds> =
  Object.freeze({
    barWarning: 70,
    barDanger: 90,
    alertNear: 80,
    alertExceeded: 100,
  })

export interface TellerCashLimit {
  currencyCode: string
  limit: number | string
}

export interface TellerCashPolicy {
  limits: readonly TellerCashLimit[]
  thresholds?: Partial<TellerCashThresholds>
}

export const DEFAULT_TELLER_CASH_POLICY: TellerCashPolicy = { limits: [] }

function validPercent(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

/**
 * Merges partial threshold overrides and falls back to defaults if ordering is
 * invalid (`0 < barWarning < barDanger`, `0 < alertNear < alertExceeded`).
 */
export function resolveThresholds(
  overrides?: Partial<TellerCashThresholds> | null
): TellerCashThresholds {
  const merged = { ...DEFAULT_TELLER_CASH_THRESHOLDS, ...(overrides ?? {}) }
  const ordered =
    validPercent(merged.barWarning) &&
    validPercent(merged.barDanger) &&
    validPercent(merged.alertNear) &&
    validPercent(merged.alertExceeded) &&
    merged.barWarning < merged.barDanger &&
    merged.alertNear < merged.alertExceeded
  return ordered ? merged : { ...DEFAULT_TELLER_CASH_THRESHOLDS }
}

export type CashBarLevel = 'normal' | 'warning' | 'danger'
export type CashAlertLevel = 'none' | 'near' | 'exceeded'

export type CashLimitStatus =
  | {
      state: 'unavailable'
      reason: 'no-balance' | 'no-limit' | 'invalid-limit'
    }
  | {
      state: 'available'
      limit: Decimal
      percent: bigint
      barLevel: CashBarLevel
      alert: CashAlertLevel
    }

/** Evaluates one currency's cash on hand against its configured limit exactly. */
export function evaluateCashLimit(
  cashOnHand: Decimal | null,
  rawLimit: number | string | null | undefined,
  thresholds: TellerCashThresholds = DEFAULT_TELLER_CASH_THRESHOLDS
): CashLimitStatus {
  if (cashOnHand === null) {
    return { state: 'unavailable', reason: 'no-balance' }
  }
  if (rawLimit === null || rawLimit === undefined || rawLimit === '') {
    return { state: 'unavailable', reason: 'no-limit' }
  }
  const limit = toDecimal(rawLimit)
  if (limit === null || compareDecimal(limit, { units: 0n, scale: 0 }) <= 0) {
    return { state: 'unavailable', reason: 'invalid-limit' }
  }
  const reaches = (percent: number): boolean => {
    const threshold = toDecimal(percent)
    return threshold !== null && atLeastPercent(cashOnHand, limit, threshold)
  }
  const barLevel: CashBarLevel = reaches(thresholds.barDanger)
    ? 'danger'
    : reaches(thresholds.barWarning)
      ? 'warning'
      : 'normal'
  const alert: CashAlertLevel = reaches(thresholds.alertExceeded)
    ? 'exceeded'
    : reaches(thresholds.alertNear)
      ? 'near'
      : 'none'
  return {
    state: 'available',
    limit,
    percent: floorPercent(cashOnHand, limit) ?? 0n,
    barLevel,
    alert,
  }
}

/** Finds the configured limit for a currency, case-insensitively. */
export function findCashLimit(
  policy: TellerCashPolicy,
  currencyCode: string
): number | string | null {
  const code = currencyCode.trim().toUpperCase()
  const match = policy.limits.find(
    entry => entry.currencyCode.trim().toUpperCase() === code
  )
  return match ? match.limit : null
}
