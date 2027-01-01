/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import axios from 'axios'

interface FineractErrorBody {
  defaultUserMessage?: string
  developerMessage?: string
  userMessageGlobalisationCode?: string
  errors?: Array<{
    defaultUserMessage?: string
    developerMessage?: string
    userMessageGlobalisationCode?: string
  }>
}

function getErrorBody(error: unknown): FineractErrorBody | null {
  if (!axios.isAxiosError(error)) return null
  const body = error.response?.data
  if (!body || typeof body !== 'object') return null
  return body as FineractErrorBody
}

export function getTenantErrorStatus(error: unknown): number | undefined {
  if (!axios.isAxiosError(error)) return undefined
  return error.response?.status
}

/** Pulls Fineract's error message from a raw axios error, or `null`. */
export function tenantManagementErrorMessage(error: unknown): string | null {
  const body = getErrorBody(error)
  if (!body) return null
  const nested = Array.isArray(body.errors) ? body.errors[0] : null
  return (
    nested?.defaultUserMessage ||
    nested?.developerMessage ||
    body.defaultUserMessage ||
    body.developerMessage ||
    null
  )
}

/** Pulls Fineract's globalisation error code, or `null`. */
export function tenantManagementErrorCode(error: unknown): string | null {
  const body = getErrorBody(error)
  if (!body) return null
  const nested = Array.isArray(body.errors) ? body.errors[0] : null
  return (
    nested?.userMessageGlobalisationCode ||
    body.userMessageGlobalisationCode ||
    null
  )
}

export type TenantErrorFallbackKey = 'unauthorized' | 'notAvailable' | 'unknown'

/** Translation key suffix under `organization:tenantManagement.errors`. */
export function tenantManagementErrorKey(
  status?: number
): TenantErrorFallbackKey {
  switch (status) {
    case 401:
      return 'unauthorized'
    case 404:
      return 'notAvailable'
    default:
      return 'unknown'
  }
}
