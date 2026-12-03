/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { BatchRequest } from '@/fineract-api'
import { formatDate } from '@/lib/date-utils'
import {
  getApiErrorMessage,
  getBatchErrorMessage,
  toggleSelectAll,
} from '../checker-batch-utils'

export { getApiErrorMessage, getBatchErrorMessage, toggleSelectAll }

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
 * Build batch request payload for approving or rejecting loan rescheduling requests.
 */
export function buildRescheduleBatchRequests(
  scheduleIds: number[],
  command: 'approve' | 'reject',
  formattedDate: string = getFormattedDate()
): BatchRequest[] {
  return scheduleIds.map((scheduleId, index) => ({
    requestId: index + 1,
    method: 'POST',
    relativeUrl: `rescheduleloans/${scheduleId}?command=${command}`,
    body: JSON.stringify(
      command === 'approve'
        ? {
            approvedOnDate: formattedDate,
            dateFormat: 'dd MMMM yyyy',
            locale: 'en',
          }
        : {
            rejectedOnDate: formattedDate,
            dateFormat: 'dd MMMM yyyy',
            locale: 'en',
          }
    ),
  }))
}

/**
 * Format a reschedule date value while preserving date-only ISO strings
 * ("YYYY-MM-DD") as local calendar dates across timezones.
 */
export function formatRescheduleDate(
  value: number[] | string | undefined | null,
  locale?: string,
  fallback = '-'
): string {
  if (!value) return fallback
  if (typeof value === 'string') {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
    if (match) {
      return formatDate(
        [Number(match[1]), Number(match[2]), Number(match[3])],
        locale,
        fallback
      )
    }
  }
  return formatDate(value, locale, fallback)
}
