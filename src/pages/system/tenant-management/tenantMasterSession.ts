/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import axios from 'axios'

import { envConfig } from '@/lib/env-config'
import { encodeBasicCredential, getServerUrl } from '@/lib/http-client'
import { TENANT_MANAGEMENT_API_PATH } from './tenantModel'

/**
 * Dedicated axios client with NO interceptors.
 * Tenant administration runs above every tenant using a separate master Basic
 * credential and deliberately NO `Fineract-Platform-TenantId` header. Using a
 * bare client prevents the app's global/tenant interceptors from overwriting
 * `Authorization`, attaching a tenant header, or triggering tenant-session
 * sign-out on a master 401.
 */
export const masterHttp = axios.create()

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

export function getTenantManagementBaseUrl(): string {
  const server = getServerUrl()
  const provider = envConfig.apiProvider.replace(/\/+$/, '')
  const version = envConfig.apiVersion.replace(/\/+$/, '')
  return `${server}${provider}${version}${TENANT_MANAGEMENT_API_PATH}`
}

/**
 * Returns true when the master credential would be sent over non-HTTPS
 * transport to a non-loopback host. Used to warn without breaking documented
 * plain-HTTP Docker deployments.
 */
export function isInsecureMasterTarget(targetUrl: string): boolean {
  try {
    const base =
      typeof window !== 'undefined' ? window.location.href : undefined
    const url = new URL(targetUrl, base)
    if (url.protocol === 'https:') return false
    if (url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname)) {
      return false
    }
    return true
  } catch {
    return true
  }
}

export function getMasterHeaders(token: string | null): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Basic ${token ?? ''}`,
  }
}

export function encodeMasterCredential(
  username: string,
  password: string
): string {
  return encodeBasicCredential(username, password)
}
