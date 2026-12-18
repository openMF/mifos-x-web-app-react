/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import axios, { CanceledError } from 'axios'
import type {
  AxiosError,
  AxiosInstance,
  InternalAxiosRequestConfig,
} from 'axios'
import {
  getApiBaseUrl,
  getAuthenticatedContext,
  getDefaultHeaders,
  getOidcPluginBaseUrl,
  getServerUrl,
  getStoredAuthSession,
  getStoredAuthSessionId,
  getOidcRenewalToken,
  needsTwoFactorVerification,
  notifyAuthSessionChange,
  normalizeServerUrl,
  TWO_FACTOR_HEADER,
  type RequestTarget,
} from '@/lib/http-client'
import { envConfig } from '@/lib/env-config'
import { isSecureUrl } from '@/lib/secure-url'
import {
  getOutdatedUserId,
  isPasswordOutdatedError,
  PASSWORD_EXPIRED_EVENT,
  type PasswordExpiredDetail,
} from '@/lib/password-renewal'
import {
  announceTwoFactorRequired,
  isTwoFactorRejection,
} from '@/lib/two-factor'
import {
  endOidcSession,
  isOidcSessionEstablished,
  renewOidcSession,
} from '@/lib/oidc-session'

export { getServerUrl }

const getBaseURL = (server = getServerUrl()) =>
  `${normalizeServerUrl(server)}${envConfig.apiProvider}${envConfig.apiVersion}/`

/** Internal metadata binding a request to the session that dispatched it. */
export type SessionBoundConfig = InternalAxiosRequestConfig & {
  _retried?: boolean
  _sessionId?: string
  _target?: RequestTarget
  _usesActiveSession?: boolean
}

const isRequestOwnedByCurrentSession = (
  config?: SessionBoundConfig
): boolean => {
  if (!config?._usesActiveSession || !config._sessionId) return false
  return getStoredAuthSessionId() === config._sessionId
}

const headerValue = (
  headers: InternalAxiosRequestConfig['headers'] | undefined,
  name: string
): string => {
  if (!headers || typeof headers !== 'object') return ''
  const get = (headers as { get?: unknown }).get
  if (typeof get === 'function') {
    const value = get.call(headers, name)
    if (value != null && value !== false) return String(value)
  }
  const wanted = name.toLowerCase()
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === wanted && value != null) return String(value)
  }
  return ''
}

const deleteHeader = (
  headers: InternalAxiosRequestConfig['headers'],
  name: string
): void => {
  const remove = (headers as { delete?: unknown }).delete
  if (typeof remove === 'function') {
    remove.call(headers, name)
  }
  const wanted = name.toLowerCase()
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === wanted) {
      delete (headers as Record<string, unknown>)[key]
    }
  }
}

const isAbsoluteUrl = (value?: string): boolean =>
  !!value && /^([a-z][a-z\d+\-.]*:)?\/\//i.test(value)

const raceWithAbort = <T>(
  promise: Promise<T>,
  signal: InternalAxiosRequestConfig['signal']
): Promise<T> => {
  if (!signal) return promise
  if (signal.aborted) {
    return Promise.reject(new CanceledError('Request aborted during renewal'))
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      cleanup()
      reject(new CanceledError('Request aborted during renewal'))
    }
    const cleanup = () => {
      if (typeof signal.removeEventListener === 'function') {
        signal.removeEventListener('abort', onAbort)
      }
    }
    if (typeof signal.addEventListener === 'function') {
      signal.addEventListener('abort', onAbort, { once: true })
    }
    promise.then(
      value => {
        cleanup()
        resolve(value)
      },
      error => {
        cleanup()
        reject(error)
      }
    )
  })
}

const isOidcPluginRequestUrl = (url: string): boolean => {
  const pluginBase = getOidcPluginBaseUrl()
  if (!pluginBase) return false
  try {
    const pluginAuthUrl = new URL(`${pluginBase}authentication/`)
    const requestUrl = new URL(url)
    return (
      requestUrl.origin === pluginAuthUrl.origin &&
      requestUrl.pathname.startsWith(pluginAuthUrl.pathname)
    )
  } catch {
    return false
  }
}

const applySessionTarget = (
  config: SessionBoundConfig,
  server: string,
  authorization = ''
): void => {
  if (!envConfig.apiUrl) return
  const targetBase = `${normalizeServerUrl(server)}${envConfig.apiProvider}${envConfig.apiVersion}`
  const defaultBase = getApiBaseUrl()
  if (config.url && isAbsoluteUrl(config.url)) {
    if (
      defaultBase &&
      (config.url === defaultBase || config.url.startsWith(`${defaultBase}/`))
    ) {
      config.url = `${targetBase}${config.url.slice(defaultBase.length)}`
    } else {
      assertSecureBearerDestination(config, authorization)
      const targetOrigin = new URL(targetBase).origin
      const requestOrigin = new URL(config.url, targetBase).origin
      if (
        requestOrigin !== targetOrigin &&
        !(
          authorization.startsWith('Bearer ') &&
          isOidcPluginRequestUrl(config.url)
        )
      ) {
        throw new CanceledError(
          `Refusing to send session credentials to a different origin: ${requestOrigin}`
        )
      }
    }
  }
  config.baseURL = getBaseURL(server)
}

const prepareSessionBoundRequest = async (
  config: SessionBoundConfig
): Promise<string> => {
  let ctx = getAuthenticatedContext()
  let renewalUnavailable = false
  if (!ctx && isRequestOwnedByCurrentSession(config)) {
    const stored = getStoredAuthSession()
    if (stored?.mode === 'oidc' && !isSecureUrl(getBaseURL(stored.server))) {
      throw new Error(
        `Refusing to send an OIDC bearer token to a non-https Fineract URL: ${getBaseURL(stored.server)}`
      )
    }
    if (needsTwoFactorVerification()) {
      // The route guard will direct the browser to verification.
      notifyAuthSessionChange()
    } else {
      const expiredToken = getOidcRenewalToken()
      if (expiredToken && config._sessionId) {
        const outcome = await raceWithAbort(
          renewOidcSession(expiredToken, config._sessionId),
          config.signal
        )
        if (outcome.status === 'invalid') {
          const ended = await endOidcSession(config._sessionId)
          if (ended && getStoredAuthSessionId() === null) {
            redirectToLogin()
          }
        } else if (outcome.status === 'unavailable') {
          renewalUnavailable = true
        }
        ctx = getAuthenticatedContext()
      }
    }
  }
  if (!ctx || !config._sessionId || ctx.session.id !== config._sessionId) {
    if (renewalUnavailable && getStoredAuthSessionId() === config._sessionId) {
      throw new Error('OIDC session renewal is temporarily unavailable')
    }
    throw new CanceledError('Session changed before request dispatch')
  }

  // Re-apply auth headers from the authoritative context so stale headers
  // from baseOptions or earlier attempts can never leak across sessions.
  deleteHeader(config.headers, 'Authorization')
  deleteHeader(config.headers, TWO_FACTOR_HEADER)
  deleteHeader(config.headers, 'Fineract-Platform-TenantId')
  Object.assign(config.headers, ctx.headers)

  config._target = ctx.target
  applySessionTarget(config, ctx.target.server, ctx.headers.Authorization ?? '')
  return ctx.headers.Authorization ?? ''
}

const assertSecureBearerDestination = (
  config: SessionBoundConfig,
  authorization: string
): void => {
  const usingBearer = authorization.startsWith('Bearer ')
  // The bearer token is a reusable credential, so never let it leave over
  // cleartext. Axios ignores baseURL when the request url is itself absolute,
  // so the destination that actually gets contacted is the one to validate.
  const destination = isAbsoluteUrl(config.url)
    ? (config.url as string)
    : (config.baseURL ?? '')

  if (usingBearer && !isSecureUrl(destination)) {
    throw new Error(
      `Refusing to send an OIDC bearer token to a non-https Fineract URL: ${destination}`
    )
  }
}

const fineract = axios.create({
  baseURL: getApiBaseUrl(),
  headers: getDefaultHeaders(),
  withCredentials: true,
})

fineract.interceptors.request.use(async rawConfig => {
  const config = rawConfig as SessionBoundConfig
  let authorization = ''

  if (config._usesActiveSession) {
    authorization = await prepareSessionBoundRequest(config)
  } else {
    if (config._sessionId) {
      throw new CanceledError('Invalid session-bound request configuration')
    }

    // A caller-supplied Authorization header wins: login, password renewal,
    // two-factor verification and the OIDC callback validate an explicit
    // credential without overwriting it with the stored session.
    const suppliedAuth = headerValue(config.headers, 'Authorization')
    const suppliedTenant = headerValue(
      config.headers,
      'Fineract-Platform-TenantId'
    )

    if (suppliedAuth) {
      authorization = suppliedAuth
      if (envConfig.apiUrl) {
        config.baseURL = getBaseURL(config._target?.server)
      }
    } else if (isUnauthenticatedEndpoint(config.url)) {
      if (envConfig.apiUrl) {
        config.baseURL = getBaseURL(config._target?.server)
      }
    } else {
      const ctx = getAuthenticatedContext()
      if (ctx) {
        const authHeaders = { ...ctx.headers }
        if (suppliedTenant) {
          delete authHeaders['Fineract-Platform-TenantId']
        }
        Object.assign(config.headers, authHeaders)
        authorization = authHeaders.Authorization ?? ''
        config._usesActiveSession = true
        config._sessionId = ctx.session.id
        config._target = ctx.target

        applySessionTarget(config, ctx.target.server, authorization)
      } else {
        const stored = getStoredAuthSession()
        if (stored?.mode === 'oidc' && stored.principal) {
          config._usesActiveSession = true
          config._sessionId = stored.id
          config._target = { server: stored.server, tenant: stored.tenant }
          authorization = await prepareSessionBoundRequest(config)
        } else if (envConfig.apiUrl) {
          config.baseURL = getBaseURL(config._target?.server)
        }
      }
    }
  }

  assertSecureBearerDestination(config, authorization)
  return config
})

// Generated OpenAPI clients use the global axios instance. Run the same
// session ownership, OIDC renewal, target-server routing, and HTTPS checks
// strictly on requests stamped with _usesActiveSession.
axios.interceptors.request.use(async rawConfig => {
  const config = rawConfig as SessionBoundConfig
  if (!config._usesActiveSession) return config
  const authorization = await prepareSessionBoundRequest(config)
  assertSecureBearerDestination(config, authorization)
  return config
})

/**
 * Endpoints that are reachable without a credential. A 401 from one of these
 * says nothing about the session, so it must not trigger a renewal. Mirrors
 * the Angular client's TokenInterceptor.
 */
const PUBLIC_ENDPOINTS = ['/auth/test', '/health']

const isPublicEndpoint = (url?: string): boolean => {
  if (!url) return false

  // Compare the path alone, so a protected request whose query string merely
  // mentions a public endpoint (?next=/health) is not mistaken for one and
  // denied its renewal. Only the pathname is read, so the base serves just to
  // make a relative request URL parseable.
  let pathname: string
  try {
    pathname = new URL(url, window.location.origin).pathname
  } catch {
    return false
  }

  return PUBLIC_ENDPOINTS.some(endpoint => pathname.endsWith(endpoint))
}

const isUnauthenticatedEndpoint = (url?: string): boolean => {
  if (isPublicEndpoint(url)) return true
  if (!url) return false
  try {
    const pathname = new URL(url, window.location.origin).pathname
    return pathname.endsWith('/authentication')
  } catch {
    return false
  }
}

/**
 * The password expired during a password session: Fineract now refuses every
 * request until it is changed. Axios runs outside the router, so the
 * signed-in layout listens for this and opens the renewal page. The change
 * request itself is never refused this way, and a bearer session changes its
 * password at the identity provider instead.
 */
const announcePasswordExpired = (error: AxiosError): Promise<never> => {
  const sent = headerValue(error.config?.headers, 'Authorization')
  const config = error.config as SessionBoundConfig | undefined
  if (sent.startsWith('Basic ')) {
    const detail: PasswordExpiredDetail = {
      userId: getOutdatedUserId(error),
      authorization: sent,
      tenant: headerValue(error.config?.headers, 'Fineract-Platform-TenantId'),
      ...(config?._sessionId ? { sessionId: config._sessionId } : {}),
    }
    window.dispatchEvent(new CustomEvent(PASSWORD_EXPIRED_EVENT, { detail }))
  }
  return Promise.reject(error)
}

const redirectToLogin = (): void => {
  // Axios runs outside the router, so this is a full navigation rather than a
  // route change. Skipping the auth routes keeps a 401 raised while signing
  // in from bouncing the page.
  const path = window.location.pathname
  if (path === '/login' || path === '/callback') return

  window.location.assign('/login')
}

const handleSessionResponseError = async (
  error: AxiosError,
  retryClient: AxiosInstance
): Promise<never> => {
  const config = error.config as SessionBoundConfig | undefined

  // A response from a retired or superseded session must never trigger
  // password renewal, two-factor prompts, OIDC renewal, logout or retries
  // against the current session.
  if (!isRequestOwnedByCurrentSession(config)) {
    return Promise.reject(error)
  }

  if (isPasswordOutdatedError(error)) return announcePasswordExpired(error)
  // A password session whose two-factor token is missing or refused: the
  // user enters a new code rather than being signed out.
  if (isTwoFactorRejection(error)) {
    return announceTwoFactorRequired(error, config?._sessionId)
  }

  if (error.response?.status !== 401 || !config) {
    return Promise.reject(error)
  }

  // Only an OIDC session can be renewed, and the credential the request
  // actually carried is the reliable signal for which one it was: a Basic
  // 401 means wrong password, not an expired token.
  const attempted = headerValue(config.headers, 'Authorization')

  if (
    config._retried ||
    !attempted.startsWith('Bearer ') ||
    !isOidcSessionEstablished() ||
    isPublicEndpoint(config.url)
  ) {
    return Promise.reject(error)
  }

  const sessionId = config._sessionId
  // Set before awaiting, so the retry below is marked no matter how the
  // renewal resolves.
  config._retried = true

  const outcome = await raceWithAbort(
    renewOidcSession(attempted.slice('Bearer '.length), sessionId),
    config.signal
  )

  // Re-check ownership after the awaited renewal before ending the session,
  // redirecting, or retrying.
  if (!isRequestOwnedByCurrentSession(config)) {
    return Promise.reject(error)
  }

  if (outcome.status === 'invalid') {
    // The credential itself is finished, so there is nothing to come back
    // to; drop the session rather than leave a dead one in storage. Only
    // redirect if this call cleared the active session and no newer session
    // started meanwhile.
    const ended = await endOidcSession(sessionId)
    if (ended && getStoredAuthSessionId() === null) {
      redirectToLogin()
    }
    return Promise.reject(error)
  }

  if (outcome.status === 'unavailable') {
    // The provider was unreachable, not disagreeable. Fail this one request
    // and leave the session intact, so a passing outage does not sign the
    // user out of work in progress.
    return Promise.reject(error)
  }

  // Preserve the original request target on retry; the request interceptor
  // refreshes the auth headers from the verified same-session context.
  config.headers.Authorization = `Bearer ${outcome.token}`

  return retryClient.request(config)
}

// Most pages call Fineract through the generated clients, which use the
// global axios instance rather than this one. Require dispatch-time session
// ownership metadata and share the same OIDC recovery path.
axios.interceptors.response.use(undefined, (error: AxiosError) =>
  handleSessionResponseError(error, axios)
)

fineract.interceptors.response.use(
  response => response,
  (error: AxiosError) => handleSessionResponseError(error, fineract)
)

export default fineract
