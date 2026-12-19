/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { envConfig } from './env-config'
import { isSecureUrl } from './secure-url'

const TOKEN_KEY = 'mifosToken'
/** Server origin chosen on the sign-in page (direct-server mode only). */
const SERVER_KEY = 'mifosServer'
/** Tenant chosen on the sign-in page. */
const TENANT_KEY = 'mifosTenant'
/**
 * Committed authenticated session record. Stored as a single JSON entry so
 * readers can bind the active credential, target server and tenant to one
 * completed sign-in and reject partial or cross-session transitions.
 *
 * Only the public AuthSession fields are exposed to React and subscribers.
 */
export const AUTH_SESSION_KEY = 'mifosAuthSessionV2'
/**
 * Access token from the OIDC flow. Kept in localStorage so the session
 * survives a reload, matching how oidc-client-ts persists the User object.
 * Mutually exclusive with mifosToken: whichever sign-in ran last clears the
 * other, so the app never holds two identities at once.
 */
const OIDC_TOKEN_KEY = 'mifosOidcAccessToken'
/** Expiry of the OIDC token, epoch seconds, as reported by the provider. */
const OIDC_EXPIRES_AT_KEY = 'mifosOidcExpiresAt'
const USER_DETAILS_KEY = 'mifosUserDetails'
const SESSION_CREDENTIAL_PREFIX = 'mifosSessionCredential:'
const SESSION_TFA_REQUIRED_PREFIX = 'mifosSessionTfaRequired:'

export interface AuthSession {
  /** Unique non-secret identifier generated for each completed sign-in. */
  id: string
  /** Credential scheme that authenticated this session. */
  mode: 'basic' | 'oidc'
  /** Fineract server origin (trimmed, without trailing slashes). */
  server: string
  /** Fineract tenant identifier. */
  tenant: string
  /**
   * Non-secret principal identifier for OIDC sessions (issuer + sub), used to
   * bind provider renewal events and sign-out to the signed-in user.
   */
  principal?: string
}

interface StoredAuthSession extends AuthSession {
  credential: string
  expiresAt?: number
  twoFactorRequired?: boolean
  twoFactorRemembered?: boolean
  user?: SignedInUser | null
  details?: Record<string, unknown> | null
}

export const readSessionUserDetails = (): unknown =>
  readStoredSession()?.details ?? null

export interface AuthenticatedContext {
  session: AuthSession
  target: RequestTarget
  headers: Record<string, string>
}

export const normalizeServerUrl = (raw: string): string =>
  raw.trim().replace(/\/+$/, '')

const generateSessionId = (): string => {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

const sessionListeners = new Set<() => void>()
let storageListenerAttached = false
let cachedRawSession: string | null = null
let cachedParsedSession: StoredAuthSession | null = null
let cachedActiveKey: string | null = null
let cachedActiveSession: AuthSession | null = null

const isSessionStorageKey = (key: string | null): boolean =>
  key === null ||
  key === AUTH_SESSION_KEY ||
  key === TOKEN_KEY ||
  key === OIDC_TOKEN_KEY ||
  key === OIDC_EXPIRES_AT_KEY ||
  key === TFA_TOKEN_KEY ||
  key.startsWith(`${TFA_TOKEN_KEY}:`) ||
  key.startsWith(SESSION_CREDENTIAL_PREFIX) ||
  key.startsWith(SESSION_TFA_REQUIRED_PREFIX) ||
  key === TFA_REQUIRED_KEY ||
  key === USER_DETAILS_KEY

const handleStorageEvent = (event: StorageEvent): void => {
  if (isSessionStorageKey(event.key)) {
    notifyAuthSessionChange()
  }
}

const ensureStorageListener = (): void => {
  if (
    storageListenerAttached ||
    typeof window === 'undefined' ||
    typeof window.addEventListener !== 'function'
  ) {
    return
  }
  storageListenerAttached = true
  window.addEventListener('storage', handleStorageEvent)
}

/**
 * Notifies same-tab subscribers that the committed session or its usability
 * changed. Safe to call from storage listeners as well.
 */
export const notifyAuthSessionChange = (): void => {
  // Force a fresh storage read without breaking reference stability of the
  // non-secret session identity across same-session credential refreshes.
  cachedRawSession = null
  cachedParsedSession = null
  sessionListeners.forEach(listener => listener())
}

/** Subscribes to same-tab and cross-tab auth session changes. */
export const subscribeAuthSession = (listener: () => void): (() => void) => {
  ensureStorageListener()
  sessionListeners.add(listener)
  return () => {
    sessionListeners.delete(listener)
  }
}

/**
 * Reads the committed session record from storage without checking whether
 * its credential or second factor is currently usable. Used internally by
 * verification and renewal flows.
 */
const readStoredSession = (): StoredAuthSession | null => {
  const raw = localStorage.getItem(AUTH_SESSION_KEY)
  if (!raw) {
    cachedRawSession = null
    cachedParsedSession = null
    return null
  }
  if (raw === cachedRawSession) {
    return cachedParsedSession
  }
  try {
    const parsed = JSON.parse(raw) as Partial<StoredAuthSession>
    if (
      typeof parsed?.id !== 'string' ||
      !parsed.id ||
      typeof parsed.credential !== 'string' ||
      !parsed.credential ||
      (parsed.mode !== 'basic' && parsed.mode !== 'oidc') ||
      typeof parsed.server !== 'string' ||
      !parsed.server.trim() ||
      typeof parsed.tenant !== 'string' ||
      !parsed.tenant.trim()
    ) {
      return null
    }
    const server = normalizeServerUrl(parsed.server)
    // Behind the reverse-proxy, requests always go to this page's origin.
    if (
      !envConfig.apiUrl &&
      typeof window !== 'undefined' &&
      window.location?.origin &&
      server !== normalizeServerUrl(window.location.origin)
    ) {
      return null
    }
    const session: StoredAuthSession = {
      credential: parsed.credential,
      expiresAt: parsed.expiresAt,
      twoFactorRequired: parsed.twoFactorRequired,
      twoFactorRemembered: parsed.twoFactorRemembered,
      user: parsed.user,
      details: parsed.details,
      id: parsed.id,
      mode: parsed.mode,
      server,
      tenant: parsed.tenant,
      ...(typeof parsed.principal === 'string' && parsed.principal
        ? { principal: parsed.principal }
        : {}),
    }
    cachedRawSession = raw
    cachedParsedSession = session
    return session
  } catch {
    return null
  }
}

const publicSession = (session: StoredAuthSession): AuthSession => ({
  id: session.id,
  mode: session.mode,
  server: session.server,
  tenant: session.tenant,
  ...(session.principal ? { principal: session.principal } : {}),
})

export const getStoredAuthSession = (): AuthSession | null => {
  const session = readStoredSession()
  return session ? publicSession(session) : null
}

const publishSession = (session: StoredAuthSession): void => {
  const previous = getStoredAuthSessionId()
  localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session))
  if (previous !== session.id) clearSessionArtifacts(previous)
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(OIDC_TOKEN_KEY)
  localStorage.removeItem(OIDC_EXPIRES_AT_KEY)
  localStorage.removeItem(TFA_REQUIRED_KEY)
  for (const store of tokenStores()) store.removeItem(TFA_TOKEN_KEY)
  notifyAuthSessionChange()
}

/** The id of the committed session record, or null if none exists. */
export const getStoredAuthSessionId = (): string | null =>
  getStoredAuthSession()?.id ?? null

const removeStoredAuthSession = (expectedMode?: AuthSession['mode']): void => {
  if (expectedMode) {
    const current = getStoredAuthSession()
    if (current && current.mode !== expectedMode) return
  }
  const sessionId = getStoredAuthSessionId()
  localStorage.removeItem(AUTH_SESSION_KEY)
  clearSessionArtifacts(sessionId)
  notifyAuthSessionChange()
}

const sessionCredential = (
  session: StoredAuthSession
): { credential: string; expiresAt?: number; providerUser?: string } => {
  const raw = localStorage.getItem(SESSION_CREDENTIAL_PREFIX + session.id)
  if (raw) {
    try {
      const value = JSON.parse(raw) as {
        credential?: string
        expiresAt?: number
        providerUser?: string
      }
      if (value.credential) {
        return {
          credential: value.credential,
          expiresAt: value.expiresAt,
          ...(typeof value.providerUser === 'string' && value.providerUser
            ? { providerUser: value.providerUser }
            : {}),
        }
      }
    } catch {
      // An invalid override cannot replace the committed credential.
    }
  }
  return { credential: session.credential, expiresAt: session.expiresAt }
}

const writeSessionCredential = (
  session: StoredAuthSession,
  credential: string,
  expiresAt?: number
): void => {
  localStorage.setItem(
    SESSION_CREDENTIAL_PREFIX + session.id,
    JSON.stringify({ credential, expiresAt })
  )
  notifyAuthSessionChange()
}

const sessionNeedsTwoFactor = (session: StoredAuthSession): boolean =>
  !!session.twoFactorRequired ||
  !!localStorage.getItem(SESSION_TFA_REQUIRED_PREFIX + session.id)

const clearSessionArtifacts = (id: string | null): void => {
  if (!id) return
  localStorage.removeItem(SESSION_CREDENTIAL_PREFIX + id)
  localStorage.removeItem(SESSION_TFA_REQUIRED_PREFIX + id)
  clearTwoFactorToken(id, false)
}

export const getAuthToken = (): string | null => {
  const session = readStoredSession()
  return session?.mode === 'basic'
    ? sessionCredential(session).credential
    : null
}

/**
 * Tenants the sign-in page offers: the configured tenant first, then the
 * others listed in FINERACT_PLATFORM_TENANTS_IDENTIFIER, without blanks or
 * repeats.
 */
export const getTenantOptions = (): string[] => {
  const tenants = [envConfig.tenantId, ...envConfig.tenantIds.split(',')]
    .map(tenant => tenant.trim())
    .filter(Boolean)
  return tenants.length > 0 ? [...new Set(tenants)] : ['default']
}

/**
 * The tenant every Fineract request is made in: the one chosen at sign-in,
 * otherwise the configured one.
 *
 * Fineract checks the credential against that tenant's users, so the
 * generated clients, the axios instance and the Copilot must all send the
 * same one. A request that sent another tenant would be refused with a 401.
 */
export const getTenantId = (): string => {
  const session = getStoredAuthSession()
  if (session) return session.tenant
  return localStorage.getItem(TENANT_KEY) || getTenantOptions()[0]
}

export const setTenantId = (tenant: string): void => {
  localStorage.setItem(TENANT_KEY, tenant)
}

export const getOidcRenewalToken = (): string | null => {
  const session = readStoredSession()
  return session?.mode === 'oidc' ? sessionCredential(session).credential : null
}

/** Passive expiry does not end the session or cancel ongoing renewal. */
export const getOidcToken = (): string | null => {
  const session = readStoredSession()
  if (session?.mode !== 'oidc') return null
  const { credential, expiresAt } = sessionCredential(session)
  if (expiresAt && expiresAt * 1000 <= Date.now()) return null
  return credential
}

export const getOidcExpiresAt = (
  expectedSessionId: string | undefined = getStoredAuthSessionId() ?? undefined
): number | undefined => {
  const session = readStoredSession()
  if (
    !session ||
    session.mode !== 'oidc' ||
    (expectedSessionId && session.id !== expectedSessionId)
  ) {
    return undefined
  }
  return sessionCredential(session).expiresAt
}

export const getSessionOidcUser = (sessionId: string): string | null => {
  const session = readStoredSession()
  if (session?.mode !== 'oidc' || session.id !== sessionId) return null
  return sessionCredential(session).providerUser ?? null
}

export const updateOidcSessionRenewal = (
  expectedSessionId: string,
  token: string,
  expiresAt: number | undefined,
  providerUser?: string
): boolean => {
  const session = readStoredSession()
  if (session?.mode !== 'oidc' || session.id !== expectedSessionId) return false
  const nextProviderUser =
    providerUser ?? sessionCredential(session).providerUser
  // Publish access token, expiry, and provider snapshot in one write so a
  // storage failure never leaves them out of sync or rolls back a rotated token.
  localStorage.setItem(
    SESSION_CREDENTIAL_PREFIX + session.id,
    JSON.stringify({
      credential: token,
      expiresAt,
      ...(nextProviderUser ? { providerUser: nextProviderUser } : {}),
    })
  )
  notifyAuthSessionChange()
  return true
}

export const setOidcToken = (
  token: string,
  expiresAt: number | undefined,
  expectedSessionId: string
): boolean => updateOidcSessionRenewal(expectedSessionId, token, expiresAt)

export const clearOidcToken = (): void => {
  removeStoredAuthSession('oidc')
  localStorage.removeItem(OIDC_TOKEN_KEY)
  localStorage.removeItem(OIDC_EXPIRES_AT_KEY)
  notifyAuthSessionChange()
}

/**
 * Base64 of the text's UTF-8 bytes. btoa alone only takes Latin-1 and throws
 * on a password with, say, € or Cyrillic letters, which Fineract accepts.
 */
export const encodeBase64Utf8 = (text: string): string => {
  let binary = ''
  for (const byte of new TextEncoder().encode(text)) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary)
}

/** The text encodeBase64Utf8 encoded. Throws on input that is not Base64. */
export const decodeBase64Utf8 = (encoded: string): string =>
  new TextDecoder().decode(
    Uint8Array.from(atob(encoded), char => char.charCodeAt(0))
  )

/**
 * The Basic credential for username:password. Spring Security reads it as
 * UTF-8, and Fineract builds base64EncodedAuthenticationKey the same way.
 */
export const encodeBasicCredential = (
  username: string,
  password: string
): string => encodeBase64Utf8(`${username}:${password}`)

/** Stores the Basic credential for a password sign-in. */
export const setBasicCredentials = (username: string, password: string) => {
  setBasicToken(encodeBasicCredential(username, password))
}

/** Stores an already encoded Basic credential (base64 of username:password). */
export const setBasicToken = (token: string): void => {
  const session = readStoredSession()
  if (session?.mode === 'basic') {
    writeSessionCredential(session, token)
  }
}

/** The username a Basic credential (base64 of username:password) is for. */
export const usernameFromBasicToken = (token: string): string | null => {
  try {
    const decoded = decodeBase64Utf8(token)
    const separator = decoded.indexOf(':')
    return separator > 0 ? decoded.slice(0, separator) : null
  } catch {
    return null
  }
}

export const clearAuthToken = (): void => {
  clearTwoFactorToken(getStoredAuthSessionId(), false)
  removeStoredAuthSession('basic')
  localStorage.removeItem(TOKEN_KEY)
  clearSignedInUser()
  clearTwoFactorState()
  notifyAuthSessionChange()
}

/** Clears the committed session and all stored auth artifacts. */
export const clearAuthSession = (): void => {
  const sessionId = getStoredAuthSessionId()
  // Remove the committed session record first so concurrent readers stop
  // treating any remaining credential as active immediately.
  localStorage.removeItem(AUTH_SESSION_KEY)
  localStorage.removeItem(TOKEN_KEY)
  clearSignedInUser()
  clearSessionArtifacts(sessionId)
  clearTwoFactorState(false)
  localStorage.removeItem(OIDC_TOKEN_KEY)
  localStorage.removeItem(OIDC_EXPIRES_AT_KEY)
  localStorage.removeItem(USER_DETAILS_KEY)
  notifyAuthSessionChange()
}

const normalizeSessionServer = (target: RequestTarget): string =>
  envConfig.apiUrl
    ? normalizeServerUrl(target.server)
    : normalizeServerUrl(
        (typeof window !== 'undefined' && window.location?.origin) ||
          target.server
      )

export interface CommitPasswordSessionInput {
  authKey: string
  target: RequestTarget
  user?: SignedInUser | null
  details?: Record<string, unknown> | null
  twoFactor?: {
    token: string
    validTo: number
    rememberMe: boolean
  }
}

/** Publish the identity, server and credential in one storage write. */
export const commitPasswordSession = ({
  authKey,
  target,
  user,
  details = null,
  twoFactor,
}: CommitPasswordSessionInput): AuthSession => {
  const session: StoredAuthSession = {
    id: generateSessionId(),
    mode: 'basic',
    server: normalizeSessionServer(target),
    tenant: target.tenant,
    credential: authKey,
    user,
    details,
    twoFactorRequired: !!twoFactor,
    twoFactorRemembered: twoFactor?.rememberMe,
  }
  if (twoFactor) {
    writeTwoFactorToken(
      twoFactor.token,
      twoFactor.validTo,
      twoFactor.rememberMe,
      session.id
    )
  }
  try {
    publishSession(session)
  } catch (error) {
    if (getStoredAuthSessionId() !== session.id)
      clearSessionArtifacts(session.id)
    throw error
  }
  return publicSession(session)
}

export interface CommitOidcSessionInput {
  accessToken: string
  expiresAt?: number
  target: RequestTarget
  principal?: string | null
  details?: Record<string, unknown> | null
  providerUser?: string
}

/**
 * Publishes a completed OIDC sign-in as a single logical transition, replacing
 * any previous Basic or OIDC session.
 */
export const commitOidcSession = ({
  accessToken,
  expiresAt,
  target,
  principal,
  details = null,
  providerUser,
}: CommitOidcSessionInput): AuthSession => {
  const session: StoredAuthSession = {
    id: generateSessionId(),
    mode: 'oidc',
    server: normalizeSessionServer(target),
    tenant: target.tenant,
    credential: accessToken,
    expiresAt,
    details,
    ...(principal ? { principal } : {}),
  }
  if (providerUser) {
    localStorage.setItem(
      SESSION_CREDENTIAL_PREFIX + session.id,
      JSON.stringify({ credential: accessToken, expiresAt, providerUser })
    )
  }
  try {
    publishSession(session)
  } catch (error) {
    if (getStoredAuthSessionId() !== session.id)
      clearSessionArtifacts(session.id)
    throw error
  }
  return publicSession(session)
}

/**
 * Two-factor authentication. When Fineract runs with
 * fineract.security.2fa.enabled, a password sign-in is only half of it: every
 * request also needs the access token Fineract gives for a valid one-time
 * code, in the Fineract-Platform-TFA-Token header. The token belongs to the
 * stored Basic credential, so it is kept beside it and dropped with it.
 */
export const TWO_FACTOR_HEADER = 'Fineract-Platform-TFA-Token'
const TFA_TOKEN_KEY = 'mifosTwoFactorToken'
/**
 * Set when the stored password session went through two-factor verification.
 * It outlives the token, so once the token expires the app asks for a new
 * code instead of sending requests Fineract will refuse.
 */
const TFA_REQUIRED_KEY = 'mifosTwoFactorRequired'

export interface StoredTwoFactorToken {
  token: string
  /** Epoch milliseconds, as Fineract reports it. */
  validTo: number
  /** The authenticated session this token was issued for. */
  sessionId?: string
}

/**
 * Where the token is kept, as in the Angular web app: with "Remember me" in
 * localStorage, so it survives closing the browser for as long as Fineract's
 * extended token lasts; otherwise in sessionStorage, so closing the browser
 * ends the verification and the next visit asks for a new code. Other tabs
 * of the same browser session get it through two-factor-sync.
 */
const tokenStores = (): Storage[] =>
  typeof sessionStorage === 'undefined'
    ? [localStorage]
    : [sessionStorage, localStorage]

const twoFactorKey = (sessionId?: string): string =>
  sessionId ? `${TFA_TOKEN_KEY}:${sessionId}` : TFA_TOKEN_KEY

const readToken = (
  store: Storage,
  expectedSessionId?: string
): StoredTwoFactorToken | null => {
  const raw = store.getItem(twoFactorKey(expectedSessionId))
  if (!raw) return null
  try {
    const stored = JSON.parse(raw) as StoredTwoFactorToken
    if (
      typeof stored?.token === 'string' &&
      stored.token &&
      typeof stored.validTo === 'number' &&
      stored.validTo > Date.now()
    ) {
      if (expectedSessionId && stored.sessionId !== expectedSessionId) {
        return null
      }
      return {
        token: stored.token,
        validTo: stored.validTo,
        ...(typeof stored.sessionId === 'string'
          ? { sessionId: stored.sessionId }
          : {}),
      }
    }
  } catch {
    // Unreadable: treated like an expired token.
  }
  return null
}

/** The stored two-factor access token and its expiry, or null. */
export const getStoredTwoFactorToken = (
  expectedSessionId: string | undefined = getStoredAuthSessionId() ?? undefined
): StoredTwoFactorToken | null => {
  for (const store of tokenStores()) {
    const stored = readToken(store, expectedSessionId)
    if (stored) return stored
  }
  return null
}

/** The stored two-factor access token, or null once it has expired. */
export const getTwoFactorToken = (
  expectedSessionId: string | undefined = getStoredAuthSessionId() ?? undefined
): string | null => getStoredTwoFactorToken(expectedSessionId)?.token ?? null

const writeTwoFactorToken = (
  token: string,
  validTo: number,
  remember: boolean,
  sessionId: string
): void => {
  const store =
    remember || typeof sessionStorage === 'undefined'
      ? localStorage
      : sessionStorage
  store.setItem(
    twoFactorKey(sessionId),
    JSON.stringify({ token, validTo, sessionId })
  )
}

export const setTwoFactorToken = (
  token: string,
  validTo: number,
  remember = false,
  sessionId: string | undefined = getStoredAuthSessionId() ?? undefined
): boolean => {
  const session = readStoredSession()
  if (!session || session.mode !== 'basic' || session.id !== sessionId)
    return false
  clearTwoFactorToken(sessionId, false)
  writeTwoFactorToken(token, validTo, remember, session.id)
  localStorage.setItem(
    SESSION_TFA_REQUIRED_PREFIX + session.id,
    remember ? 'remembered' : 'required'
  )
  notifyAuthSessionChange()
  return true
}

export const isTwoFactorRemembered = (): boolean => {
  const session = readStoredSession()
  if (!session) return false
  const setting = localStorage.getItem(SESSION_TFA_REQUIRED_PREFIX + session.id)
  return setting ? setting === 'remembered' : !!session.twoFactorRemembered
}

export const clearTwoFactorToken = (
  sessionId: string | null = getStoredAuthSessionId(),
  notify = true
): void => {
  if (sessionId) {
    for (const store of tokenStores()) store.removeItem(twoFactorKey(sessionId))
  }
  if (notify) notifyAuthSessionChange()
}

export const clearTwoFactorState = (notify = true): void => {
  clearTwoFactorToken(getStoredAuthSessionId(), false)
  for (const store of tokenStores()) store.removeItem(TFA_TOKEN_KEY)
  localStorage.removeItem(TFA_REQUIRED_KEY)
  if (notify) notifyAuthSessionChange()
}

/**
 * True when the stored password session needs a new two-factor code before
 * Fineract accepts anything: it was verified once, and that token is gone.
 */
export const needsTwoFactorVerification = (): boolean => {
  const session = readStoredSession()
  return (
    !!session &&
    session.mode === 'basic' &&
    !!getAuthToken() &&
    sessionNeedsTwoFactor(session) &&
    !getTwoFactorToken(session.id)
  )
}

/**
 * Who signed in with a password, from Fineract's /authentication response.
 * Kept so it survives a reload: changing your own password needs the user id,
 * which nothing else in the app knows.
 */
const USER_KEY = 'mifosUser'

export interface SignedInUser {
  userId: number
  username: string
  officeName?: string
  roles?: { id?: number; name?: string; description?: string }[]
}

export const setSignedInUser = (user: SignedInUser): void => {
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export const getSignedInUser = (): SignedInUser | null => {
  const session = readStoredSession()
  return session?.mode === 'basic' ? (session.user ?? null) : null
}

export const clearSignedInUser = (): void => {
  localStorage.removeItem(USER_KEY)
}

const targetApiBaseUrl = (server: string): string =>
  `${envConfig.apiUrl ? normalizeServerUrl(server) : ''}${envConfig.apiProvider}${envConfig.apiVersion}`

/**
 * Reads the active, complete authenticated context as a single consistent
 * snapshot, or null when signed out, mid-transition, incomplete (including
 * legacy sessions without a committed session record or basic sessions missing
 * a required two-factor token), or expired.
 */
export const getAuthenticatedContext = (): AuthenticatedContext | null => {
  const stored = readStoredSession()
  if (!stored) return null
  const session = publicSession(stored)
  const target = { server: stored.server, tenant: stored.tenant }
  const headers: Record<string, string> = {
    'Fineract-Platform-TenantId': stored.tenant,
  }
  const { credential, expiresAt } = sessionCredential(stored)
  if (stored.mode === 'oidc') {
    if (expiresAt && expiresAt * 1000 <= Date.now()) return null
    if (!isSecureUrl(targetApiBaseUrl(stored.server))) return null
    headers.Authorization = `Bearer ${credential}`
  } else {
    const twoFactorToken = getTwoFactorToken(stored.id)
    if (sessionNeedsTwoFactor(stored) && !twoFactorToken) return null
    headers.Authorization = `Basic ${credential}`
    if (twoFactorToken) headers[TWO_FACTOR_HEADER] = twoFactorToken
  }
  return readStoredSession()?.id === stored.id
    ? { session, target, headers }
    : null
}

/**
 * The non-secret identity of the active, complete authenticated session, or
 * null. Cached by session record and usability so useSyncExternalStore gets a
 * stable object reference between session changes.
 */
export const getAuthSession = (): AuthSession | null => {
  const ctx = getAuthenticatedContext()
  const stored = getStoredAuthSession()
  const active =
    ctx?.session ??
    (stored?.mode === 'oidc' && stored.principal && !getOidcToken()
      ? stored
      : null)
  if (!active) {
    cachedActiveKey = null
    cachedActiveSession = null
    return null
  }
  const key = `${active.id}|${active.mode}|${active.server}|${active.tenant}|${active.principal ?? ''}`
  if (key === cachedActiveKey && cachedActiveSession) {
    return cachedActiveSession
  }
  cachedActiveKey = key
  cachedActiveSession = active
  return cachedActiveSession
}

/** True when a complete authenticated session is active. */
export const hasSession = (): boolean => getAuthSession() !== null

export const getAuthHeaders = (): Record<string, string> => {
  const ctx = getAuthenticatedContext()
  if (ctx) return { ...ctx.headers }

  return {
    'Fineract-Platform-TenantId': getTenantId(),
  }
}

export const getDefaultHeaders = (): Record<string, string> => {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }
}

export const getAllHeaders = (): Record<string, string> => {
  return {
    ...getDefaultHeaders(),
    ...getAuthHeaders(),
  }
}

/**
 * Base URL of the Mifos security plugin's /authentication endpoints
 * (FINERACT_PLUGIN_OIDC_API_URL), with a trailing slash. Null when OIDC is off
 * or no plugin URL is configured.
 *
 * This is only for the plugin's user administration calls. Fineract's own REST
 * API keeps its normal base URL in OIDC mode and just carries the bearer
 * token, which is how the Angular client uses the same setting.
 */
export const getOidcPluginBaseUrl = (): string | null => {
  if (!envConfig.oidcEnabled || !envConfig.oidcApiUrl) return null

  // Resolved to an absolute URL because Axios joins any non-absolute request
  // URL onto the Fineract baseURL, even one starting with "/". A same-origin
  // value such as "/fineract-provider/" would otherwise be requested under
  // "/fineract-provider/api/".
  try {
    const resolved = new URL(envConfig.oidcApiUrl, window.location.origin).href
    return `${resolved.replace(/\/+$/, '')}/`
  } catch {
    return null
  }
}

export const getApiBaseUrl = (): string => {
  const url = envConfig.apiUrl
  const provider = envConfig.apiProvider
  const version = envConfig.apiVersion

  // When apiUrl is empty, build a relative URL so the request goes
  // through the same origin (nginx reverse-proxy → local Fineract)
  const base = url ? url.replace(/\/$/, '') : ''
  return `${base}${provider}${version}`
}

/**
 * The Fineract server the app talks to. Behind the Docker/nginx or Vite
 * reverse-proxy (empty envConfig.apiUrl) that is this page's own origin.
 */
export const getServerUrl = (): string => {
  if (!envConfig.apiUrl) return window.location.origin
  const session = getStoredAuthSession()
  if (session) return session.server
  const rawServer = localStorage.getItem(SERVER_KEY) || envConfig.apiUrl
  return normalizeServerUrl(rawServer)
}

/**
 * Where a request goes. Every request reads the server and tenant from
 * storage when it is sent, and another tab can change both meanwhile, so a
 * flow that must reach one account captures them once and sends there.
 */
export interface RequestTarget {
  server: string
  tenant: string
}

export const captureTarget = (): RequestTarget => ({
  server: getServerUrl(),
  tenant: getTenantId(),
})

/**
 * URL and headers for a request to that target. When the server is chosen
 * at sign-in the URL is absolute, since Axios then ignores the base URL the
 * request interceptor sets; behind the proxy it is always this origin. The
 * interceptor keeps a tenant header given here.
 */
export const requestTo = (
  target: RequestTarget,
  path: string
): { url: string; headers: Record<string, string> } => ({
  url: envConfig.apiUrl
    ? `${normalizeServerUrl(target.server)}${envConfig.apiProvider}${envConfig.apiVersion}/${path.replace(/^\/+/, '')}`
    : path,
  headers: { 'Fineract-Platform-TenantId': target.tenant },
})
