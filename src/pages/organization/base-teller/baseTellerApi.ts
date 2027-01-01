/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import axios from 'axios'
import fineract from '@/lib/axios'
import { parseExactJson } from '@/lib/exact-json'
import { registerStateOf } from './baseTellerView'
import type {
  AssignmentResolution,
  CashHolding,
  CashierClosingContext,
  CashierClosingReceipt,
  CashierOption,
  ClosingOutcome,
  CurrencyRegister,
  FineractId,
  RegisterSnapshot,
  RegisterState,
  Section,
  TellerAssignment,
  TellerOption,
  TransactionHistorySearch,
  WorkspaceIdentity,
} from './types'

export const WORKSPACE_HISTORY_LIMIT = 500
const CASHIER_LOOKUP_CONCURRENCY = 4
const NO_CACHE_HEADERS = { 'Cache-Control': 'no-cache' }

type CashiersResponse =
  | { cashiers?: CashierOption[]; tellerName?: string; officeName?: string }
  | CashierOption[]

function httpStatusOf(error: unknown): number {
  if (axios.isAxiosError(error)) {
    return error.response?.status ?? 0
  }
  return 0
}

function toSectionFailure(error: unknown): Section<never> {
  const status = httpStatusOf(error)
  return status === 401 || status === 403
    ? { status: 'forbidden' }
    : { status: 'error' }
}

function normalizeFineractDate(
  value: string | number[] | null | undefined
): string | null {
  if (Array.isArray(value) && value.length >= 3) {
    const [year, month, day] = value
    if (
      Number.isInteger(year) &&
      Number.isInteger(month) &&
      Number.isInteger(day)
    ) {
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }
    return null
  }
  if (typeof value === 'string') {
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim())
    return match ? match[1] : null
  }
  return null
}

/**
 * Checks whether a cashier assignment covers `businessDate`.
 * Protects against v1 endpoints that return historical or future assignments
 * even when called with/without date range filters (FINERACT-3427).
 */
export function isCashierActiveOnDate(
  cashier: CashierOption,
  businessDate: string
): boolean {
  const start = normalizeFineractDate(cashier.startDate)
  const end = normalizeFineractDate(cashier.endDate)
  if (start && businessDate < start) return false
  if (end && businessDate > end) return false
  return true
}

function tellerList(
  response: TellerOption[] | { pageItems?: TellerOption[] }
): TellerOption[] {
  return Array.isArray(response) ? response : (response.pageItems ?? [])
}

/**
 * Mirrors Angular `registerFromContext`: a completed closing needs both flags,
 * and a register is only `open` or `not-opened` while the context is `OPEN`.
 */
export function registerFromContext(
  context: CashierClosingContext
): RegisterState {
  if (
    context.registerStatus === 'COMPLETED' &&
    context.status === 'COMPLETED'
  ) {
    return 'completed'
  }
  if (context.status !== 'OPEN') {
    return 'unknown'
  }
  return context.registerStatus === 'OPEN' ||
    context.registerStatus === 'NOT_OPENED'
    ? registerStateOf(context.registerStatus)
    : 'unknown'
}

/** Runs async work across items with bounded concurrency, preserving strict failure semantics. */
async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let nextIndex = 0
  const runners = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (nextIndex < items.length) {
        const current = nextIndex++
        results[current] = await worker(items[current])
      }
    }
  )
  await Promise.all(runners)
  return results
}

/**
 * Finds the teller windows assigned to the signed-in user for today's business date.
 * Uses standard Fineract v1 `/tellers` and `/tellers/{id}/cashiers`.
 *
 * Any failed teller/cashier lookup fails the whole resolution so a hidden second
 * assignment can never be masked as a single match.
 */
export async function resolveAssignments(
  identity: WorkspaceIdentity,
  signal?: AbortSignal
): Promise<AssignmentResolution> {
  if (identity.staffId === null) {
    return { kind: 'none', reason: 'no-staff' }
  }
  const staffId = String(identity.staffId)
  try {
    const res = await fineract.get<
      TellerOption[] | { pageItems?: TellerOption[] }
    >('/v1/tellers', { headers: NO_CACHE_HEADERS, signal })
    const tellers = tellerList(res.data)
    if (tellers.length === 0) {
      return { kind: 'none', reason: 'no-assignment' }
    }
    const groups = await mapWithConcurrency(
      tellers,
      CASHIER_LOOKUP_CONCURRENCY,
      async teller => {
        const cashierRes = await fineract.get<CashiersResponse>(
          `/v1/tellers/${teller.id}/cashiers`,
          { headers: NO_CACHE_HEADERS, signal }
        )
        return { teller, response: cashierRes.data }
      }
    )

    const found = new Map<string, TellerAssignment>()
    for (const { teller, response } of groups) {
      const cashiers = Array.isArray(response)
        ? response
        : (response.cashiers ?? [])
      const header = Array.isArray(response) ? {} : response
      for (const cashier of cashiers) {
        if (
          cashier.staffId === null ||
          cashier.staffId === undefined ||
          String(cashier.staffId) !== staffId ||
          !isCashierActiveOnDate(cashier, identity.businessDate)
        ) {
          continue
        }
        found.set(String(cashier.id), {
          cashierId: cashier.id,
          tellerId: cashier.tellerId ?? teller.id,
          tellerName:
            cashier.tellerName ?? header.tellerName ?? teller.name ?? '',
          cashierName: cashier.staffName ?? cashier.cashierName ?? '',
          officeName: cashier.officeName ?? header.officeName ?? null,
        })
      }
    }
    const assignments = [...found.values()].sort(
      (a, b) =>
        a.tellerName.localeCompare(b.tellerName) ||
        String(a.cashierId).localeCompare(String(b.cashierId))
    )
    return assignments.length > 0
      ? { kind: 'resolved', assignments }
      : { kind: 'none', reason: 'no-assignment' }
  } catch (error) {
    if (axios.isCancel(error) || signal?.aborted) {
      throw error
    }
    return {
      kind: 'error',
      reason:
        toSectionFailure(error).status === 'forbidden'
          ? 'forbidden'
          : 'unavailable',
    }
  }
}

/** Loads cash holdings for one cashier and business date (Savings Plugin v2 endpoint). */
export async function loadHoldings(
  cashierId: FineractId,
  businessDate: string,
  signal?: AbortSignal
): Promise<Section<CashHolding[]>> {
  try {
    const res = await fineract.get<string>(
      '/v2/base-teller/cash-operations/holdings',
      {
        params: { cashierId, businessDate },
        headers: NO_CACHE_HEADERS,
        responseType: 'text',
        signal,
      }
    )
    const rows =
      typeof res.data === 'string'
        ? parseExactJson<unknown>(res.data)
        : res.data
    return Array.isArray(rows)
      ? { status: 'ready', data: rows as CashHolding[] }
      : { status: 'error' }
  } catch (error) {
    if (axios.isCancel(error) || signal?.aborted) {
      throw error
    }
    return toSectionFailure(error)
  }
}

/** Loads register closing context per currency plus closing outcome if completed. */
export async function loadRegisters(
  cashierId: FineractId,
  currencyCodes: readonly string[],
  businessDate: string,
  signal?: AbortSignal
): Promise<Section<RegisterSnapshot>> {
  const currencies = [
    ...new Set(
      currencyCodes.map(code => code.trim().toUpperCase()).filter(Boolean)
    ),
  ]
  if (currencies.length === 0) {
    return { status: 'ready', data: { registers: [], outcomes: [] } }
  }

  const results = await Promise.all(
    currencies.map(async currencyCode => {
      try {
        const res = await fineract.get<string>(
          '/v2/base-teller/closings/context',
          {
            params: { cashierId, currencyCode, businessDate },
            headers: NO_CACHE_HEADERS,
            responseType: 'text',
            signal,
          }
        )
        const context =
          typeof res.data === 'string'
            ? parseExactJson<CashierClosingContext>(res.data)
            : (res.data as unknown as CashierClosingContext)
        return {
          currencyCode,
          context,
          failure: null as Section<never> | null,
        }
      } catch (error) {
        if (axios.isCancel(error) || signal?.aborted) {
          throw error
        }
        return {
          currencyCode,
          context: null as CashierClosingContext | null,
          failure: toSectionFailure(error),
        }
      }
    })
  )

  if (results.every(result => result.failure !== null)) {
    return results[0].failure as Section<never>
  }

  const registers: CurrencyRegister[] = results.map(
    ({ currencyCode, context }) => {
      const belongsToRequest =
        context !== null &&
        String(context.cashierId) === String(cashierId) &&
        context.businessDate === businessDate &&
        context.currencyCode.trim().toUpperCase() === currencyCode
      return {
        currencyCode,
        state:
          belongsToRequest && context
            ? registerFromContext(context)
            : 'unknown',
        closingId:
          belongsToRequest && context ? (context.closingId ?? null) : null,
      }
    }
  )

  const completed = registers.filter(
    register => register.state === 'completed' && register.closingId !== null
  )
  if (completed.length === 0) {
    return { status: 'ready', data: { registers, outcomes: [] } }
  }

  const outcomes = await Promise.all(
    completed.map(async register => {
      try {
        const res = await fineract.get<string>(
          `/v2/base-teller/closings/${register.closingId}`,
          { headers: NO_CACHE_HEADERS, responseType: 'text', signal }
        )
        const receipt =
          typeof res.data === 'string'
            ? parseExactJson<CashierClosingReceipt>(res.data)
            : (res.data as unknown as CashierClosingReceipt)
        if (
          String(receipt.cashierId) === String(cashierId) &&
          receipt.businessDate === businessDate &&
          receipt.currencyCode.trim().toUpperCase() === register.currencyCode
        ) {
          const outcome: ClosingOutcome = {
            currencyCode: register.currencyCode,
            difference: receipt.difference ?? null,
            differenceType: receipt.differenceType ?? null,
            authorizedOn: receipt.authorizedOn ?? null,
          }
          return outcome
        }
        return null
      } catch (error) {
        if (axios.isCancel(error) || signal?.aborted) {
          throw error
        }
        // Closing difference is optional; its failure must not hide register state.
        return null
      }
    })
  )

  return {
    status: 'ready',
    data: {
      registers,
      outcomes: outcomes.filter(
        (outcome): outcome is ClosingOutcome => outcome !== null
      ),
    },
  }
}

/** Loads recorded transaction history for one cashier and business date. */
export async function loadHistory(
  cashierId: FineractId,
  businessDate: string,
  signal?: AbortSignal
): Promise<Section<TransactionHistorySearch>> {
  const tellerId = Number(cashierId)
  if (!Number.isSafeInteger(tellerId) || tellerId <= 0) {
    return { status: 'error' }
  }
  try {
    const res = await fineract.get<string>(
      '/v2/base-teller/transaction-history',
      {
        params: {
          tellerId,
          fromDate: businessDate,
          toDate: businessDate,
          sort: 'transactionDate',
          order: 'DESC',
          offset: 0,
          limit: WORKSPACE_HISTORY_LIMIT,
        },
        headers: NO_CACHE_HEADERS,
        responseType: 'text',
        signal,
      }
    )
    const parsed =
      typeof res.data === 'string'
        ? parseExactJson<TransactionHistorySearch>(res.data)
        : (res.data as unknown as TransactionHistorySearch)
    return parsed &&
      Array.isArray(parsed.items) &&
      Number.isFinite(parsed.totalFilteredRecords)
      ? { status: 'ready', data: parsed }
      : { status: 'error' }
  } catch (error) {
    if (axios.isCancel(error) || signal?.aborted) {
      throw error
    }
    return toSectionFailure(error)
  }
}
