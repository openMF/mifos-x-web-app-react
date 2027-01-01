/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type {
  GetCentersCenterIdResponse,
  GetCentersSavingsAccounts,
} from '@/fineract-api'
import { dateArrayToInputValue } from '@/lib/date-utils'

// Module augmentation: add activationDate to generated PostCentersCenterIdRequest
// and externalId/staffId to PutCentersCenterIdRequest to ensure type safety
// without unsafe casts when calling centersApi.activate2 and centersApi.update12
declare module '@/fineract-api' {
  interface PostCentersCenterIdRequest {
    activationDate?: string
  }
  interface PutCentersCenterIdRequest {
    externalId?: string
    staffId?: number
  }
}

export interface CenterMeetingCalendar {
  id?: number
  nextTenRecurringDates?: Array<number[] | string>
  frequency?: {
    id?: number
    code?: string
    value?: string
  }
  humanReadable?: string
}

export interface CenterGroupMember {
  id?: number
  accountNo?: string
  name?: string
  officeName?: string
  timeline?: {
    submittedOnDate?: number[] | string
  }
  status?: {
    id?: number
    code?: string
    value?: string
    description?: string
  }
}

export interface ExtendedCenterResponse extends GetCentersCenterIdResponse {
  accountNo?: string
  externalId?: string
  active?: boolean
  staffId?: number
  staffName?: string
  staffOptions?: Array<{
    id?: number
    displayName?: string
  }>
  activationDate?: number[] | string
  collectionMeetingCalendar?: CenterMeetingCalendar
  groupMembers?: CenterGroupMember[]
  timeline?: {
    submittedOnDate?: number[] | string
    activatedOnDate?: number[] | string
    closedOnDate?: number[] | string
  }
}

/**
 * Extra fields Fineract returns on GET /centers/{id}/accounts that are omitted
 * from the generated GetCentersSavingsAccounts OpenAPI model.
 */
export interface ExtendedCenterSavingsAccount extends Omit<
  GetCentersSavingsAccounts,
  'accountNo' | 'currency' | 'timeline'
> {
  accountNo?: string | number
  accountBalance?: number
  lastActiveTransactionDate?: number[] | string
  currency?: {
    code?: string
    name?: string
    decimalPlaces?: number
    displaySymbol?: string
  }
  timeline?: {
    submittedOnDate?: number[] | string
    approvedOnDate?: number[] | string
    activatedOnDate?: number[] | string
    closedOnDate?: number[] | string
  }
  status?: {
    id?: number
    code?: string
    value?: string
    description?: string
    submittedAndPendingApproval?: boolean
    approved?: boolean
    active?: boolean
    closed?: boolean
  }
}

export interface NormalizedGroupSummary {
  activeClients: number
  activeGroupBorrowers: number
  activeGroupLoans: number
  activeClientBorrowers: number
  activeClientLoans: number
  activeOverdueClientLoans: number
  activeOverdueGroupLoans: number
}

export const EMPTY_GROUP_SUMMARY: NormalizedGroupSummary = {
  activeClients: 0,
  activeGroupBorrowers: 0,
  activeGroupLoans: 0,
  activeClientBorrowers: 0,
  activeClientLoans: 0,
  activeOverdueClientLoans: 0,
  activeOverdueGroupLoans: 0,
}

const toCount = (value: unknown): number => {
  const num = Number(value)
  return Number.isFinite(num) ? num : 0
}

/**
 * Parses the GroupSummaryCounts report response.
 * Fineract returns a plain array when genericResultSet=false, while the
 * OpenAPI client types it as `{ data: [...] }`. Column names also vary across
 * backends (lowercase on PostgreSQL, camelCase on demo, Title Case in older
 * mocks), so keys are matched case-insensitively without spaces.
 */
export const parseGroupSummaryCounts = (
  raw: unknown
): NormalizedGroupSummary => {
  const row = Array.isArray(raw)
    ? (raw[0] as Record<string, unknown> | undefined)
    : ((raw as { data?: Record<string, unknown>[] } | undefined)?.data?.[0] as
        | Record<string, unknown>
        | undefined)

  if (!row || typeof row !== 'object') return { ...EMPTY_GROUP_SUMMARY }

  const normalized: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(row)) {
    normalized[key.toLowerCase().replace(/\s+/g, '')] = value
  }

  return {
    activeClients: toCount(normalized.activeclients),
    activeGroupBorrowers: toCount(normalized.activegroupborrowers),
    activeGroupLoans: toCount(normalized.activegrouploans),
    activeClientBorrowers: toCount(normalized.activeclientborrowers),
    activeClientLoans: toCount(normalized.activeclientloans),
    activeOverdueClientLoans: toCount(
      normalized.overdueclientloans ?? normalized.activeoverdueclientloans
    ),
    activeOverdueGroupLoans: toCount(
      normalized.overduegrouploans ?? normalized.activeoverduegrouploans
    ),
  }
}

export const isCenterClosed = (center?: ExtendedCenterResponse): boolean => {
  if (!center?.status) return false
  const status = center.status as {
    id?: number
    code?: string
    description?: string
    value?: string
  }
  return (
    status.code === 'groupingStatusType.closed' ||
    status.description === 'Closed' ||
    status.value === 'Closed' ||
    status.id === 600
  )
}

export type NarrationOption = {
  id: number
  name?: string
  value?: string
  description?: string
}

export type CenterApiErrorResponse = {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

export const toDateInput = (val?: unknown): string => {
  if (Array.isArray(val)) return dateArrayToInputValue(val as number[])
  if (typeof val === 'string') return val.split('T')[0]
  return ''
}

export const buildCenterUpdatePayload = (
  name: string,
  externalId?: string,
  staffId?: string
) => ({
  name: name.trim(),
  externalId: externalId?.trim(),
  staffId: staffId ? Number(staffId) : undefined,
})
