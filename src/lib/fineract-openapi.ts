/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
//This file has the configuration for base url for fineract using openapi generator

import { Configuration } from '@/fineract-api'
import { envConfig } from '@/lib/env-config'
import {
  getApiBaseUrl,
  getAuthenticatedContext,
  getDefaultHeaders,
  getStoredAuthSession,
  getTenantId,
  normalizeServerUrl,
  type AuthSession,
} from '@/lib/http-client'

export const getConfiguration = () => {
  const configuration = new Configuration({ basePath: getApiBaseUrl() })

  // The generated clients read baseOptions on every request. Most pages build
  // their client once, when the module loads, and every route is imported
  // before sign-in; reading the authenticated context here keeps those clients
  // on the current session and stamps dispatch-time ownership metadata so
  // Axios can renew expired OIDC tokens, route to the session's server, and
  // prevent late responses from a retired sign-in from triggering auth handling.
  Object.defineProperty(configuration, 'baseOptions', {
    get: () => {
      const ctx = getAuthenticatedContext()
      if (ctx) {
        return {
          headers: { ...getDefaultHeaders(), ...ctx.headers },
          withCredentials: true,
          _sessionId: ctx.session.id,
          _target: ctx.target,
          _usesActiveSession: true,
        }
      }
      const stored = getStoredAuthSession()
      if (stored?.mode === 'oidc' && stored.principal) {
        return {
          headers: getDefaultHeaders(),
          withCredentials: true,
          _sessionId: stored.id,
          _target: { server: stored.server, tenant: stored.tenant },
          _usesActiveSession: true,
        }
      }
      return {
        headers: {
          ...getDefaultHeaders(),
          'Fineract-Platform-TenantId': getTenantId(),
        },
        withCredentials: true,
      }
    },
  })

  return configuration
}

/**
 * Configuration bound to one completed authenticated session. Pair with the
 * configured `fineract` Axios instance so requests are routed to the session's
 * server and tenant and rejected before dispatch if the session changes.
 */
export const getSessionConfiguration = (session: AuthSession) => {
  const basePath = `${envConfig.apiUrl ? normalizeServerUrl(session.server) : ''}${envConfig.apiProvider}${envConfig.apiVersion}`
  const configuration = new Configuration({ basePath })

  Object.defineProperty(configuration, 'baseOptions', {
    get: () => {
      const ctx = getAuthenticatedContext()
      const headers =
        ctx && ctx.session.id === session.id
          ? { ...getDefaultHeaders(), ...ctx.headers }
          : getDefaultHeaders()

      return {
        headers,
        withCredentials: true,
        _sessionId: session.id,
        _target: { server: session.server, tenant: session.tenant },
        _usesActiveSession: true,
      }
    },
  })

  return configuration
}
