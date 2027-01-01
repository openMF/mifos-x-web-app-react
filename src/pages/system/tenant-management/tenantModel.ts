/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/** Lifecycle statuses the tenant management plugin recognises. */
export type TenantStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED'

/**
 * A tenant's read-write database connection.
 *
 * The password is deliberately absent: the plugin stores it encrypted and never
 * returns it from any endpoint, so the UI treats it as write-only throughout.
 */
export interface TenantConnection {
  id: number
  schemaName: string
  schemaServer: string
  schemaServerPort: string
  schemaUsername: string
  schemaConnectionParameters?: string
  autoUpdate: boolean
}

export interface Tenant {
  id: number
  identifier: string
  name: string
  timezoneId: string
  /**
   * `null` when the stored value is not one the plugin recognises. Such a
   * tenant is refused with 503 until its status is set again.
   */
  status: TenantStatus | null
  description?: string
  contactEmail?: string
  joinedDate?: number[]
  createdDate?: string
  lastModifiedDate?: string
  connection: TenantConnection
}

export interface TenantsPage {
  pageItems: Tenant[]
  totalFilteredRecords: number
}

/** Selectable values owned by the backend. */
export interface TenantTemplate {
  timezones: string[]
  statuses: string[]
}

export interface TenantsQuery {
  search?: string
  status?: string
  offset?: number
  limit?: number
}

export type TenantStatusCommand = 'activate' | 'deactivate' | 'suspend'

/** Allowed tenant identifier (travels in Fineract-Platform-TenantId). */
export const TENANT_IDENTIFIER_PATTERN = /^[a-z0-9][a-z0-9_-]{0,99}$/

/** Allowed PostgreSQL schema / database name (used in CREATE DATABASE DDL). */
export const TENANT_SCHEMA_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/

/** Basic email pattern matching form validation expectations. */
export const TENANT_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const TENANT_PORT_MIN = 1
export const TENANT_PORT_MAX = 65535

/** Max tenants the backend returns in one page. */
export const TENANTS_PAGE_SIZE = 200

export interface CreateTenantPayload {
  identifier: string
  name: string
  timezoneId: string
  description?: string
  contactEmail?: string
  schemaName: string
  schemaServer: string
  /** Sent as a string, matching the backend contract. */
  schemaServerPort: string
  schemaUsername: string
  /** Write-only: stored encrypted and never returned. */
  schemaPassword: string
  schemaConnectionParameters?: string
  autoUpdate?: boolean
  status?: string
}

/**
 * Partial update payload. Omitting a field leaves it unchanged.
 * `identifier` is deliberately absent; empty string clears optional text fields.
 */
export interface UpdateTenantPayload {
  name?: string
  timezoneId?: string
  description?: string
  contactEmail?: string
  schemaServer?: string
  schemaServerPort?: string
  schemaUsername?: string
  /** Omit to keep the stored password. */
  schemaPassword?: string
  schemaConnectionParameters?: string
  autoUpdate?: boolean
}

export interface TestConnectionPayload {
  schemaName: string
  schemaServer: string
  schemaServerPort: string
  schemaUsername: string
  /** Used for this probe only; never stored. */
  schemaPassword: string
  schemaConnectionParameters?: string
}

export interface TestConnectionResponse {
  reachable: boolean
  serverReachable: boolean
  credentialsAccepted: boolean
  schemaPresent: boolean
}

export interface DeleteTenantResponse {
  resourceId: number
}

/**
 * Verified master credential bound to the exact API base URL it was verified
 * against, preventing cross-tab server changes from redirecting requests.
 * Kept strictly in memory — never persisted to localStorage or sessionStorage.
 */
export interface MasterSessionAuth {
  token: string
  baseUrl: string
}

/** Path of the tenant management plugin API below `/fineract-provider/api`. */
export const TENANT_MANAGEMENT_API_PATH = '/v1/admin/tenants'

/**
 * Checks that a port string contains only decimal digits and falls within the
 * valid TCP port range (rejecting exponent notation like `5e3`).
 */
export function isValidTenantPort(value: string): boolean {
  const trimmed = value.trim()
  if (!/^\d+$/.test(trimmed)) return false
  const num = Number(trimmed)
  return (
    Number.isInteger(num) && num >= TENANT_PORT_MIN && num <= TENANT_PORT_MAX
  )
}
