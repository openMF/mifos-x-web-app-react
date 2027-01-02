/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { Configuration } from '@/fineract-api'
import { envConfig } from '@/lib/env-config'
import {
  captureTarget,
  getAuthHeaders,
  getAuthToken,
  getDefaultHeaders,
  getOidcSessionId,
  getOidcToken,
  getTwoFactorToken,
  hasSession,
  type RequestTarget,
} from '@/lib/http-client'
import { isSecureUrl } from '@/lib/secure-url'
import { getStoredUserDetails } from '@/lib/user-details'

export interface WizardSessionSnapshot {
  target: RequestTarget
  authToken: string | null
  hasOidcSession: boolean
  oidcSessionId: string | null
  twoFactorToken: string | null
  userId?: number
  username?: string
}

const SESSION_STORAGE_KEYS = new Set([
  'mifosTenant',
  'mifosServer',
  'mifosToken',
  'mifosOidcAccessToken',
  'mifosOidcExpiresAt',
  'mifosOidcSessionId',
  'mifosTwoFactorToken',
  'mifosTwoFactorRequired',
  'mifosUserDetails',
  'mifosUser',
])

/** Captures the active server, tenant, and signed-in credential identity. */
export const captureWizardSession = (): WizardSessionSnapshot => {
  const details = getStoredUserDetails()
  return {
    target: captureTarget(),
    authToken: getAuthToken(),
    hasOidcSession: getOidcToken() !== null,
    oidcSessionId: getOidcSessionId(),
    twoFactorToken: getTwoFactorToken(),
    userId: details?.userId,
    username: details?.username,
  }
}

/**
 * True when sign-out, tenant/server switch, or another credential replaced
 * the session that opened the current wizard run. Routine OIDC access-token
 * renewal preserves the session identity and does not invalidate the run.
 */
export const hasWizardSessionChanged = (
  snapshot: WizardSessionSnapshot
): boolean => {
  if (!hasSession()) return true

  const currentTarget = captureTarget()
  if (
    currentTarget.server !== snapshot.target.server ||
    currentTarget.tenant !== snapshot.target.tenant
  ) {
    return true
  }

  if (
    getAuthToken() !== snapshot.authToken ||
    (getOidcToken() !== null) !== snapshot.hasOidcSession ||
    getOidcSessionId() !== snapshot.oidcSessionId ||
    getTwoFactorToken() !== snapshot.twoFactorToken
  ) {
    return true
  }

  const details = getStoredUserDetails()
  return (
    details?.userId !== snapshot.userId ||
    details?.username !== snapshot.username
  )
}

/** True when a browser `storage` event affects auth, server, or tenant state. */
export const isRelevantSessionStorageEvent = (event: StorageEvent): boolean =>
  event.key === null || SESSION_STORAGE_KEYS.has(event.key)

/**
 * Builds an OpenAPI configuration pinned to the wizard run's captured server,
 * tenant, and session identity so cross-tab server/tenant/credential switches
 * cannot redirect a request or send another session's credential to the
 * captured server. Routine OIDC renewal remains valid.
 */
export const getWizardConfiguration = (
  snapshot: WizardSessionSnapshot
): Configuration => {
  const { target } = snapshot
  const basePath = envConfig.apiUrl
    ? `${target.server}${envConfig.apiProvider}${envConfig.apiVersion}`
    : `${envConfig.apiProvider}${envConfig.apiVersion}`
  const configuration = new Configuration({ basePath })

  Object.defineProperty(configuration, 'baseOptions', {
    get: () => {
      if (hasWizardSessionChanged(snapshot)) {
        throw new Error('Wizard session changed')
      }
      const headers: Record<string, string> = {
        ...getDefaultHeaders(),
        ...getAuthHeaders(),
        'Fineract-Platform-TenantId': target.tenant,
      }
      if (
        headers.Authorization?.startsWith('Bearer ') &&
        !isSecureUrl(basePath)
      ) {
        console.error(
          'Refusing to attach the OIDC bearer token: the pinned Fineract server URL is not https.'
        )
        delete headers.Authorization
      }
      return { headers, withCredentials: true }
    },
  })

  return configuration
}
