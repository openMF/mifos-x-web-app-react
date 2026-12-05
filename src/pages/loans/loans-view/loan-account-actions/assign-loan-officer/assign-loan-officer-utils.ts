/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { AxiosError } from 'axios'
import type { PostLoansLoanIdRequest } from '@/fineract-api'

export type StaffOfficerOption = {
  id?: number
  displayName?: string
}

type FineractErrorBody = {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

/**
 * Convert Fineract staff objects (which use displayName) into Select options.
 */
export function mapOfficerOptions(
  options: StaffOfficerOption[] | undefined
): Array<{ id: string; name: string }> {
  if (!Array.isArray(options)) return []
  return options
    .filter((o): o is StaffOfficerOption & { id: number } => o.id != null)
    .map(o => ({
      id: String(o.id),
      name: o.displayName ?? '',
    }))
}

/**
 * Build the POST /loans/{loanId}?command=assignloanofficer payload.
 */
export function buildAssignLoanOfficerPayload(params: {
  toLoanOfficerId: number
  fromLoanOfficerId?: number
  assignmentDate: string
}): PostLoansLoanIdRequest {
  const payload: PostLoansLoanIdRequest = {
    toLoanOfficerId: params.toLoanOfficerId,
    assignmentDate: params.assignmentDate,
    dateFormat: 'yyyy-MM-dd',
    locale: 'en',
  }
  if (params.fromLoanOfficerId != null) {
    payload.fromLoanOfficerId = params.fromLoanOfficerId
  }
  return payload
}

/**
 * Resolve the loan general view route from URL params.
 */
export function getLoanReturnPath(params: {
  clientId?: string
  groupId?: string
  loanId?: string
}): string | null {
  if (params.clientId && params.loanId) {
    return `/clients/${params.clientId}/loans-accounts/${params.loanId}/general`
  }
  if (params.groupId && params.loanId) {
    return `/groups/${params.groupId}/loans-accounts/${params.loanId}/general`
  }
  return null
}

/**
 * Extract Fineract's user-facing error message or return the fallback.
 */
export function getAssignOfficerErrorMessage(
  err: unknown,
  fallback: string
): string {
  const data = (err as AxiosError<FineractErrorBody> | undefined)?.response
    ?.data
  const nested = data?.errors?.[0]?.defaultUserMessage?.trim()
  if (nested) return nested
  const top = data?.defaultUserMessage?.trim()
  return top || fallback
}
