/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type {
  CreateTenantPayload,
  DeleteTenantResponse,
  MasterSessionAuth,
  Tenant,
  TenantsPage,
  TenantsQuery,
  TenantStatusCommand,
  TenantTemplate,
  TestConnectionPayload,
  TestConnectionResponse,
  UpdateTenantPayload,
} from './tenantModel'
import { TENANTS_PAGE_SIZE } from './tenantModel'
import {
  getMasterHeaders,
  getTenantManagementBaseUrl,
  masterHttp,
} from './tenantMasterSession'

/**
 * Ensures the active server selection has not changed in another tab since
 * the master credential was verified. Never sends the credential to a
 * different server.
 */
function assertVerifiedTarget(auth: MasterSessionAuth): string {
  if (getTenantManagementBaseUrl() !== auth.baseUrl) {
    const error = new Error(
      'Server changed after master sign-in. Please sign in again.'
    )
    error.name = 'MasterTargetChangedError'
    throw error
  }
  return auth.baseUrl
}

export async function verifyMasterCredentials(
  auth: MasterSessionAuth,
  signal?: AbortSignal
): Promise<TenantTemplate> {
  const baseUrl = assertVerifiedTarget(auth)
  const res = await masterHttp.get<TenantTemplate>(`${baseUrl}/template`, {
    headers: getMasterHeaders(auth.token),
    signal,
  })
  return res.data
}

export async function fetchTenantTemplate(
  auth: MasterSessionAuth,
  signal?: AbortSignal
): Promise<TenantTemplate> {
  const baseUrl = assertVerifiedTarget(auth)
  const res = await masterHttp.get<TenantTemplate>(`${baseUrl}/template`, {
    headers: getMasterHeaders(auth.token),
    signal,
  })
  return res.data
}

export async function fetchTenantsPage(
  auth: MasterSessionAuth,
  query: TenantsQuery = {},
  signal?: AbortSignal
): Promise<TenantsPage> {
  const baseUrl = assertVerifiedTarget(auth)
  const params: Record<string, string | number> = {
    offset: query.offset ?? 0,
    limit: query.limit ?? TENANTS_PAGE_SIZE,
  }
  if (query.search) params.search = query.search
  if (query.status) params.status = query.status
  const res = await masterHttp.get<TenantsPage>(baseUrl, {
    headers: getMasterHeaders(auth.token),
    params,
    signal,
  })
  return res.data
}

export async function fetchAllTenants(
  auth: MasterSessionAuth,
  signal?: AbortSignal
): Promise<Tenant[]> {
  const all: Tenant[] = []
  let offset = 0
  let total = 0

  do {
    const page = await fetchTenantsPage(
      auth,
      { offset, limit: TENANTS_PAGE_SIZE },
      signal
    )
    const items = Array.isArray(page?.pageItems) ? page.pageItems : []
    total = page?.totalFilteredRecords ?? items.length
    all.push(...items)
    offset += items.length
    if (items.length === 0) break
  } while (offset < total)

  return all
}

export async function fetchTenantById(
  auth: MasterSessionAuth,
  tenantId: number | string,
  signal?: AbortSignal
): Promise<Tenant> {
  const baseUrl = assertVerifiedTarget(auth)
  const res = await masterHttp.get<Tenant>(`${baseUrl}/${tenantId}`, {
    headers: getMasterHeaders(auth.token),
    signal,
  })
  return res.data
}

export async function createTenant(
  auth: MasterSessionAuth,
  payload: CreateTenantPayload
): Promise<Tenant> {
  const baseUrl = assertVerifiedTarget(auth)
  const res = await masterHttp.post<Tenant>(baseUrl, payload, {
    headers: getMasterHeaders(auth.token),
  })
  return res.data
}

export async function updateTenant(
  auth: MasterSessionAuth,
  tenantId: number | string,
  payload: UpdateTenantPayload
): Promise<Tenant> {
  const baseUrl = assertVerifiedTarget(auth)
  const res = await masterHttp.put<Tenant>(`${baseUrl}/${tenantId}`, payload, {
    headers: getMasterHeaders(auth.token),
  })
  return res.data
}

/**
 * Sends `{}` explicitly because the backend endpoint consumes JSON and rejects
 * a POST with an empty body.
 */
export async function changeTenantStatus(
  auth: MasterSessionAuth,
  tenantId: number | string,
  command: TenantStatusCommand
): Promise<Tenant> {
  const baseUrl = assertVerifiedTarget(auth)
  const res = await masterHttp.post<Tenant>(
    `${baseUrl}/${tenantId}`,
    {},
    { headers: getMasterHeaders(auth.token), params: { command } }
  )
  return res.data
}

export async function deleteTenant(
  auth: MasterSessionAuth,
  tenantId: number | string
): Promise<DeleteTenantResponse> {
  const baseUrl = assertVerifiedTarget(auth)
  const res = await masterHttp.delete<DeleteTenantResponse>(
    `${baseUrl}/${tenantId}`,
    { headers: getMasterHeaders(auth.token) }
  )
  return res.data
}

export async function testTenantConnection(
  auth: MasterSessionAuth,
  payload: TestConnectionPayload,
  signal?: AbortSignal
): Promise<TestConnectionResponse> {
  const baseUrl = assertVerifiedTarget(auth)
  const res = await masterHttp.post<TestConnectionResponse>(
    `${baseUrl}/test-connection`,
    payload,
    { headers: getMasterHeaders(auth.token), signal }
  )
  return res.data
}
