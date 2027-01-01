/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  type Decimal,
  absDecimal,
  addDecimal,
  decimalToString,
  floorPercent,
  isNegativeDecimal,
  isZeroDecimal,
  subtractDecimal,
  toDecimal,
} from '@/lib/decimal'
import type {
  CashHolding,
  CurrencyRegister,
  FineractId,
  RegisterState,
  TransactionHistoryItem,
  TransactionHistorySearch,
} from './types'

export const RECENT_OPERATION_COUNT = 5

export interface MovementSummary {
  currencyCode: string
  openingFunds: Decimal
  inflows: Decimal
  outflows: Decimal
  settlements: Decimal
  expectedCash: Decimal
  cashOnHand: Decimal
  difference: Decimal
  inflowShare: number | null
}

/**
 * Cash-only movement summary matching the Savings Plugin formula:
 * `expectedCash = openingFunds + inflows − outflows − settlementsAndDeposits`.
 */
export function buildMovement(holding: CashHolding): MovementSummary | null {
  const openingFunds = toDecimal(holding.openingFunds)
  const inflows = toDecimal(holding.inflows)
  const outflows = toDecimal(holding.outflows)
  const settlements = toDecimal(holding.settlementsAndDeposits)
  const cashOnHand = toDecimal(holding.currentBalance)
  if (!openingFunds || !inflows || !outflows || !settlements || !cashOnHand) {
    return null
  }
  const expectedCash = subtractDecimal(
    subtractDecimal(addDecimal(openingFunds, inflows), outflows),
    settlements
  )
  const movement = addDecimal(inflows, outflows)
  const share =
    isZeroDecimal(movement) || isNegativeDecimal(movement)
      ? null
      : floorPercent(inflows, movement)
  return {
    currencyCode: holding.currencyCode.trim().toUpperCase(),
    openingFunds,
    inflows,
    outflows,
    settlements,
    expectedCash,
    cashOnHand,
    difference: subtractDecimal(cashOnHand, expectedCash),
    inflowShare: share === null ? null : Number(share > 100n ? 100n : share),
  }
}

export function matchingHoldings(
  holdings: readonly CashHolding[],
  cashierId: FineractId,
  businessDate: string
): { rows: CashHolding[]; mismatched: boolean } {
  const rows = holdings.filter(
    holding =>
      String(holding.cashierId) === String(cashierId) &&
      holding.businessDate === businessDate
  )
  return { rows, mismatched: rows.length !== holdings.length }
}

const INTERNAL_OPERATIONS = new Set([
  'ALLOCATE_CASH',
  'CASH_ALLOCATION',
  'CASH_SETTLEMENT',
  'CLOSE_CASHIER',
])
const OPENING_CONCEPTS = new Set([
  'HEAD_CASHIER_ALLOCATION',
  'OPERATIONAL_TELLER_ALLOCATION',
])

export interface HistoryFacts {
  operationsToday: number
  openedAt: string | null
  lastCountAt: string | null
  inflowCount: number | null
  outflowCount: number | null
  complete: boolean
}

function timeOf(item: TransactionHistoryItem): number {
  const time = Date.parse(item.transactionDate)
  return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time
}

function isPositive(value: number | string | null | undefined): boolean {
  const decimal = toDecimal(value)
  return decimal !== null && decimal.units > 0n
}

export function deriveHistoryFacts(
  search: TransactionHistorySearch,
  currencyCode: string | null
): HistoryFacts {
  const items = search.items
  const complete = items.length >= search.totalFilteredRecords
  const openings = items.filter(
    item =>
      item.historyId.startsWith('CASH_ALLOCATION:') &&
      item.operation === 'ALLOCATE_CASH' &&
      item.status === 'COMPLETED' &&
      OPENING_CONCEPTS.has(item.concept) &&
      isPositive(item.inflow)
  )
  const closings = items.filter(
    item =>
      item.historyId.startsWith('CASHIER_CLOSING:') &&
      item.status === 'COMPLETED'
  )
  const earliest = openings.length
    ? openings.reduce((a, b) => (timeOf(a) <= timeOf(b) ? a : b))
    : null
  const latest = closings.length
    ? closings.reduce((a, b) => (timeOf(a) >= timeOf(b) ? a : b))
    : null
  const currency = currencyCode?.trim().toUpperCase() ?? null
  const customerRows = items.filter(
    item =>
      !INTERNAL_OPERATIONS.has(item.operation) &&
      (item.currencyCode ?? '').trim().toUpperCase() === currency
  )
  return {
    operationsToday: search.totalFilteredRecords,
    openedAt: complete && earliest ? earliest.transactionDate : null,
    lastCountAt: latest ? latest.transactionDate : null,
    inflowCount:
      complete && currency
        ? customerRows.filter(item => isPositive(item.inflow)).length
        : null,
    outflowCount:
      complete && currency
        ? customerRows.filter(item => isPositive(item.outflow)).length
        : null,
    complete,
  }
}

export interface RecentOperation {
  historyId: string
  transactionDate: string
  operation: string
  reference: string
  currencyCode: string
  decimalPlaces: number | null
  status: string
  direction: 'in' | 'out' | 'none'
  amount: Decimal | null
}

export function recentOperations(
  items: readonly TransactionHistoryItem[],
  limit: number = RECENT_OPERATION_COUNT
): RecentOperation[] {
  return [...items]
    .sort(
      (a, b) => timeOf(b) - timeOf(a) || b.historyId.localeCompare(a.historyId)
    )
    .slice(0, limit)
    .map(item => {
      const inflow = toDecimal(item.inflow)
      const outflow = toDecimal(item.outflow)
      let direction: RecentOperation['direction'] = 'none'
      let amount: Decimal | null = null
      if (inflow && outflow) {
        const net = subtractDecimal(inflow, outflow)
        direction = isZeroDecimal(net)
          ? 'none'
          : isNegativeDecimal(net)
            ? 'out'
            : 'in'
        amount = isZeroDecimal(net) ? null : absDecimal(net)
      }
      return {
        historyId: item.historyId,
        transactionDate: item.transactionDate,
        operation: item.operation,
        reference: item.reference,
        currencyCode: (item.currencyCode ?? '').trim().toUpperCase(),
        decimalPlaces: item.decimalPlaces,
        status: item.status,
        direction,
        amount,
      }
    })
}

export function summarizeRegister(
  registers: readonly CurrencyRegister[] | null
): RegisterState {
  if (registers === null) return 'unknown'
  if (registers.length === 0) return 'not-opened'
  const states = registers.map(register => register.state)
  if (states.includes('open')) return 'open'
  if (states.includes('unknown')) return 'unknown'
  return states.includes('completed') ? 'completed' : 'not-opened'
}

export function registerStateOf(
  status: string | null | undefined
): RegisterState {
  switch (status) {
    case 'OPEN':
      return 'open'
    case 'NOT_OPENED':
      return 'not-opened'
    case 'COMPLETED':
      return 'completed'
    default:
      return 'unknown'
  }
}

export function buildIdentityKey(parts: {
  tenant: string
  userId: number | null
  officeId: number | null
  staffId: number | null
  businessDate: string
}): string {
  return [
    parts.tenant,
    parts.userId,
    parts.officeId,
    parts.staffId,
    parts.businessDate,
  ].join('|')
}

export function resolveLocale(language: string | null | undefined): string {
  try {
    return Intl.NumberFormat.supportedLocalesOf(language ? [language] : [])
      .length
      ? (language as string)
      : 'en-US'
  } catch {
    return 'en-US'
  }
}

function significantScale(value: Decimal): number {
  let { units, scale } = value
  while (scale > 0 && units % 10n === 0n) {
    units /= 10n
    scale -= 1
  }
  return scale
}

export function formatMoney(
  value: Decimal,
  currencyCode: string,
  locale: string,
  decimalPlaces: number | null = null,
  fractionDigitLimit = 6
): string {
  const code = currencyCode.trim().toUpperCase()
  try {
    const base = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
    })
    const minimum =
      decimalPlaces ?? base.resolvedOptions().minimumFractionDigits ?? 2
    const digits = Math.min(
      Math.max(minimum, significantScale(value)),
      fractionDigitLimit
    )
    const formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
    return formatter.format(decimalToString(value) as unknown as number)
  } catch {
    return `${decimalToString(value)} ${code}`
  }
}

export function formatSignedMoney(
  value: Decimal,
  direction: 'in' | 'out' | 'none',
  currencyCode: string,
  locale: string,
  decimalPlaces: number | null = null
): string {
  const text = formatMoney(
    absDecimal(value),
    currencyCode,
    locale,
    decimalPlaces
  )
  return direction === 'in'
    ? `+${text}`
    : direction === 'out'
      ? `−${text}`
      : text
}

export function formatClock(
  iso: string | null | undefined,
  locale: string,
  timeZone?: string
): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(date)
}

export function formatBusinessDate(
  businessDate: string,
  locale: string
): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(businessDate)
  if (!match) return null
  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  )
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}
