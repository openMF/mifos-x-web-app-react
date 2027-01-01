/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { AxiosError } from 'axios'
import type { BatchRequest, BatchResponse } from '@/fineract-api'

type FineractErrorBody = {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

const extractFineractMessage = (data: unknown): string | null => {
  if (!data || typeof data !== 'object') return null
  const err = data as FineractErrorBody
  const rawNested = Array.isArray(err.errors)
    ? err.errors[0]?.defaultUserMessage
    : undefined
  const nested = typeof rawNested === 'string' ? rawNested.trim() : ''
  if (nested) return nested
  const top =
    typeof err.defaultUserMessage === 'string'
      ? err.defaultUserMessage.trim()
      : ''
  return top || null
}

/**
 * Inspect Fineract batch responses for any non-200 item and return its user message.
 * Treats a non-array or empty response as a failure. Returns null when every item succeeded.
 */
export function getBatchErrorMessage(
  responses: BatchResponse[] | undefined,
  fallback: string
): string | null {
  if (!Array.isArray(responses)) {
    return extractFineractMessage(responses) ?? fallback
  }
  if (responses.length === 0) {
    return fallback
  }
  if (responses.some(item => !item || typeof item !== 'object')) {
    return fallback
  }
  const failedItem = responses.find(item => item.statusCode !== 200)
  if (!failedItem) return null

  if (failedItem.body) {
    try {
      const parsed: unknown =
        typeof failedItem.body === 'string'
          ? JSON.parse(failedItem.body)
          : failedItem.body
      const msg = extractFineractMessage(parsed)
      if (msg) return msg
    } catch {
      // Fall back to generic message when body is not valid JSON
    }
  }
  return fallback
}

/**
 * Extract Fineract's user-facing message from an Axios error, or return the fallback.
 */
export function getApiErrorMessage(err: unknown, fallback: string): string {
  const data = (err as AxiosError<FineractErrorBody> | undefined)?.response
    ?.data
  return extractFineractMessage(data) ?? fallback
}

/**
 * Calculate next selected IDs after master toggle.
 */
export function toggleSelectAll(
  currentSelected: number[],
  visibleIds: Array<number | undefined | null>
): number[] {
  const validIds = visibleIds.filter((id): id is number => id != null)
  const allSelected =
    validIds.length > 0 && validIds.every(id => currentSelected.includes(id))

  if (allSelected) {
    return currentSelected.filter(id => !validIds.includes(id))
  }
  return Array.from(new Set([...currentSelected, ...validIds]))
}

/**
 * Retain only selected IDs that are still present in the current pending list.
 */
export function reconcileSelectedIds(
  currentSelected: number[],
  validIds: Array<number | undefined | null>
): number[] {
  if (currentSelected.length === 0) return currentSelected
  const validSet = new Set(validIds.filter((id): id is number => id != null))
  return currentSelected.filter(id => validSet.has(id))
}

/**
 * Whether a client name matches the filter text, ignoring case and the spaces
 * around the text. A blank filter matches every row, also one without a name.
 */
export function matchesNameFilter(
  name: string | null | undefined,
  filter: string
): boolean {
  const term = filter.trim().toLowerCase()
  return !term || Boolean(name?.toLowerCase().includes(term))
}

/**
 * Format a Date object to dd MMMM yyyy string (e.g. 24 November 2026).
 */
export function getFormattedDate(date: Date = new Date()): string {
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
}

/**
 * Build batch request payload for approving loans, disbursing loans, or activating clients.
 */
export function buildCheckerBatchRequests(
  ids: number[],
  target: 'loan-approve' | 'loan-disburse' | 'client-approve',
  formattedDate: string = getFormattedDate()
): BatchRequest[] {
  const config = {
    'loan-approve': {
      url: (id: number) => `loans/${id}?command=approve`,
      dateKey: 'approvedOnDate',
    },
    'loan-disburse': {
      url: (id: number) => `loans/${id}?command=disburse`,
      dateKey: 'actualDisbursementDate',
    },
    'client-approve': {
      url: (id: number) => `clients/${id}?command=activate`,
      dateKey: 'activationDate',
    },
  }[target]

  return ids.map((id, index) => ({
    requestId: index + 1,
    method: 'POST',
    relativeUrl: config.url(id),
    body: JSON.stringify({
      [config.dateKey]: formattedDate,
      dateFormat: 'dd MMMM yyyy',
      locale: 'en',
    }),
  }))
}
