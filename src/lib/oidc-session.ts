/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { ErrorResponse, ErrorTimeout, User, UserManager } from 'oidc-client-ts'
import type { StateStore, UserManagerSettings } from 'oidc-client-ts'

import {
  clearOidcToken,
  getOidcExpiresAt,
  getOidcToken,
  getOidcRenewalToken,
  getSessionOidcUser,
  subscribeAuthSession,
  getStoredAuthSession,
  setOidcToken,
  updateOidcSessionRenewal,
  type AuthSession,
} from '@/lib/http-client'
import { getOidcUserManager } from '@/lib/oidc-config'

/**
 * Collision-free non-secret identifier for the OIDC user (issuer + subject).
 * Returns null when the user carries no subject claim.
 */
export const getOidcPrincipal = (
  user: Pick<User, 'profile'> | null | undefined
): string | null => {
  const sub = user?.profile?.sub
  if (typeof sub !== 'string' || !sub) return null
  const iss = typeof user?.profile?.iss === 'string' ? user.profile.iss : ''
  return JSON.stringify([iss, sub])
}

/**
 * True when an oidc-client-ts user belongs to the given committed OIDC
 * session. Fails closed when the session or user lacks a principal.
 */
export const doesOidcUserMatchSession = (
  user: Pick<User, 'profile'> | null | undefined,
  session: Pick<AuthSession, 'id' | 'mode' | 'principal'> | null | undefined
): boolean => {
  if (!session || session.mode !== 'oidc') return false
  const expectedPrincipal = session.principal
  const userPrincipal = getOidcPrincipal(user)
  return (
    !!expectedPrincipal &&
    !!userPrincipal &&
    userPrincipal === expectedPrincipal
  )
}

interface EstablishedOidcSession {
  sessionId: string
  principal: string | null
}

const seedEstablishedSession = (): EstablishedOidcSession | null => {
  const current = getStoredAuthSession()
  if (current?.mode !== 'oidc' || !current.principal) return null
  return {
    sessionId: current.id,
    principal: current.principal ?? null,
  }
}

/**
 * The validated OIDC session this tab recognizes.
 *
 * The callback route deliberately withholds the access token from storage
 * until Fineract has accepted it, so that an unvalidated token can never
 * survive into a reload. Binding this record to both session id and principal
 * keeps renewal events from writing a retired or other user's token into the
 * active session.
 *
 * Seeded from storage so a reload mid-session is recognised as established.
 */
let establishedSession: EstablishedOidcSession | null = seedEstablishedSession()

/** Called by the callback route once Fineract has accepted the token. */
export const markOidcSessionEstablished = (
  sessionId?: string,
  principal?: string | null
): void => {
  const current = getStoredAuthSession()
  if (!current || current.mode !== 'oidc') return
  if (sessionId && current.id !== sessionId) return
  establishedSession = {
    sessionId: current.id,
    principal: principal ?? current.principal ?? null,
  }
}

/** Clears this tab's established OIDC session marker if it matches. */
export const clearOidcSessionState = (expectedSessionId?: string): void => {
  if (
    expectedSessionId &&
    establishedSession &&
    establishedSession.sessionId !== expectedSessionId
  ) {
    return
  }
  establishedSession = null
}

/**
 * Whether there is an established OIDC session matching the active record.
 *
 * Guards the 401 handler as well as the subscription below. The token the
 * callback route sends to /userdetails is a bearer credential that Fineract
 * has not accepted yet, so a 401 there means the sign-in was rejected, not
 * that a session lapsed — renewing in response would store exactly the token
 * the validation just refused.
 */
export const isOidcSessionEstablished = (): boolean => {
  if (!establishedSession) return false
  const current = getStoredAuthSession()
  return current?.mode === 'oidc' && current.id === establishedSession.sessionId
}

const getUserStoreKey = (manager: UserManager): string =>
  `user:${manager.settings.authority}:${manager.settings.client_id}`

const readSharedUserRaw = async (
  manager: UserManager
): Promise<string | null> => {
  if (!(manager instanceof UserManager)) return null
  return manager.settings.userStore
    .get(getUserStoreKey(manager))
    .catch(() => null)
}

/**
 * Forgets the session locally.
 *
 * Returns true when this call cleared the matching session, or false when a
 * different session already replaced it.
 */
export const endOidcSession = async (
  expectedSessionId?: string
): Promise<boolean> => {
  const current = getStoredAuthSession()
  if (expectedSessionId && current?.id !== expectedSessionId) {
    return false
  }
  establishedSession = null
  clearOidcToken()

  try {
    const manager = getOidcUserManager()
    if (manager) {
      const storedRaw = await readSharedUserRaw(manager)
      const storedUser = await manager.getUser().catch(() => null)
      if (
        getStoredAuthSession() === null &&
        (!current?.principal ||
          !storedUser ||
          doesOidcUserMatchSession(storedUser, current))
      ) {
        // Re-read immediately before removal to narrow the cross-tab race
        // with a replacement sign-in writing to the shared provider store.
        const latestRaw = await readSharedUserRaw(manager)
        if (
          getStoredAuthSession() === null &&
          (!(manager instanceof UserManager) || latestRaw === storedRaw)
        ) {
          await manager.removeUser()
        }
      }
    }
  } catch (error) {
    console.error('Could not clear the stored OIDC user', error)
  }
  return true
}

const canAdoptOidcUser = (
  user: User | null | undefined,
  expectedSessionId?: string,
  requireEstablished = false
): boolean => {
  if (!user?.access_token) return false
  const current = getStoredAuthSession()
  if (!current || current.mode !== 'oidc') return false
  if (expectedSessionId && current.id !== expectedSessionId) return false
  if (
    requireEstablished &&
    (!establishedSession || establishedSession.sessionId !== current.id)
  ) {
    return false
  }
  const expectedPrincipal =
    current.principal ??
    (establishedSession?.sessionId === current.id
      ? establishedSession.principal
      : null)
  const userPrincipal = getOidcPrincipal(user)
  return (
    !!expectedPrincipal &&
    !!userPrincipal &&
    userPrincipal === expectedPrincipal
  )
}

let subscribed = false

/**
 * Starts silent renewals bound to the session that was active when expiry
 * approached. Unattributed `userLoaded` events are intentionally not mirrored
 * into storage because they do not identify which sign-in initiated them.
 */
const subscribeToRenewals = (): void => {
  const manager = getOidcUserManager()
  if (!manager || subscribed) return

  subscribed = true

  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let expiryTimer: ReturnType<typeof setTimeout> | undefined

  const MAX_TIMEOUT_MS = 2_147_483_647
  const scheduleSessionExpiry = (sessionId: string) => {
    clearTimeout(expiryTimer)
    const expiresAt = getOidcExpiresAt(sessionId)
    if (!expiresAt) return
    const leadMs =
      (manager.settings.accessTokenExpiringNotificationTimeInSeconds ?? 60) *
      1000
    const delayMs = expiresAt * 1000 - leadMs - Date.now()
    if (delayMs <= 0) return
    if (delayMs > MAX_TIMEOUT_MS) {
      // Re-arm instead of renewing early for tokens longer than setTimeout's cap.
      expiryTimer = setTimeout(() => {
        const session = getStoredAuthSession()
        if (
          session?.mode === 'oidc' &&
          session.id === sessionId &&
          establishedSession?.sessionId === sessionId
        ) {
          scheduleSessionExpiry(sessionId)
        }
      }, MAX_TIMEOUT_MS)
      return
    }
    expiryTimer = setTimeout(() => {
      const session = getStoredAuthSession()
      if (
        session?.mode === 'oidc' &&
        session.id === sessionId &&
        establishedSession?.sessionId === sessionId
      ) {
        void renewBeforeExpiry(sessionId, 2)
      }
    }, delayMs)
  }

  const renewBeforeExpiry = async (
    sessionId: string,
    remainingRetries: number
  ) => {
    if (getStoredAuthSession()?.id !== sessionId) return
    const staleToken = getOidcRenewalToken()
    if (!staleToken) return
    const outcome = await renewOidcSession(staleToken, sessionId)
    if (getStoredAuthSession()?.id !== sessionId) return
    if (outcome.status === 'invalid' && !getOidcToken()) {
      await endOidcSession(sessionId)
    } else if (outcome.status === 'renewed') {
      scheduleSessionExpiry(sessionId)
    } else if (outcome.status === 'unavailable' && remainingRetries > 0) {
      clearTimeout(retryTimer)
      retryTimer = setTimeout(
        () => void renewBeforeExpiry(sessionId, remainingRetries - 1),
        2000
      )
    }
  }

  const seedSessionTimers = (sessionId: string) => {
    if (!getOidcToken() && getOidcRenewalToken()) {
      // oidc-client-ts cancels the expiring timer for already-expired tokens,
      // so recover immediately on reload or session switch.
      void renewBeforeExpiry(sessionId, 2)
      return
    }
    scheduleSessionExpiry(sessionId)
    void manager.getUser().catch(() => null)
  }

  manager.events.addAccessTokenExpiring(() => {
    const session = getStoredAuthSession()
    if (
      !session ||
      session.mode !== 'oidc' ||
      !establishedSession ||
      establishedSession.sessionId !== session.id
    ) {
      return
    }
    void renewBeforeExpiry(session.id, 2)
  })

  manager.events.addSilentRenewError(error => {
    // Not fatal on its own: the token is still valid until it expires, and a
    // request that outlives it recovers through the 401 handler in lib/axios.
    console.error('OIDC silent renewal failed', error)
  })

  // A shared record is committed only after Fineract accepts the token.
  subscribeAuthSession(() => {
    const next = seedEstablishedSession()
    if (next?.sessionId === establishedSession?.sessionId) {
      if (next) scheduleSessionExpiry(next.sessionId)
      return
    }
    clearTimeout(retryTimer)
    clearTimeout(expiryTimer)
    establishedSession = next
    if (next) seedSessionTimers(next.sessionId)
  })

  // Seed renewal or the expiring timer after a reload.
  if (establishedSession) {
    seedSessionTimers(establishedSession.sessionId)
  }
}

/**
 * Why a renewal did not produce a usable token.
 *
 * The distinction decides whether the user keeps their session: a provider
 * that is briefly unreachable must not sign anyone out, while a credential
 * the provider has actually rejected cannot be recovered from.
 */
export type RenewalOutcome =
  | { status: 'renewed'; token: string }
  | { status: 'invalid' }
  | { status: 'unavailable' }

/**
 * OAuth error codes that mean the credential itself is finished — revoked,
 * already consumed, or requiring the user to interact with the provider
 * again. Anything else is treated as a transient failure.
 */
const FATAL_OAUTH_ERRORS = new Set([
  'invalid_grant',
  'invalid_client',
  'unauthorized_client',
  'login_required',
  'interaction_required',
  'consent_required',
  'account_selection_required',
])

const isFatal = (error: unknown): boolean => {
  return (
    error instanceof ErrorResponse &&
    !!error.error &&
    FATAL_OAUTH_ERRORS.has(error.error)
  )
}

/** Stores a renewed user and returns its access token when still in the same OIDC session and principal. */
const adopt = (user: User, expectedSessionId?: string): string | null => {
  if (!canAdoptOidcUser(user, expectedSessionId)) return null
  return expectedSessionId &&
    setOidcToken(user.access_token, user.expires_at, expectedSessionId)
    ? user.access_token
    : null
}

/**
 * A usable token that is not the one which just failed.
 *
 * automaticSilentRenew drives signinSilent() from its own timer, so a renewal
 * can already have happened — or be happening — outside this module. Checking
 * the store first keeps a request that failed on a superseded token from
 * spending a second refresh token to learn the same thing, which under
 * refresh-token rotation is what invalidates the other path's renewal.
 */
const tokenNewerThan = async (
  staleToken: string,
  expectedSessionId?: string
): Promise<string | null> => {
  const current = getStoredAuthSession()
  if (
    current?.mode === 'oidc' &&
    (!expectedSessionId || current.id === expectedSessionId)
  ) {
    const storedToken = getOidcToken()
    if (storedToken && storedToken !== staleToken) {
      return storedToken
    }
  }

  const manager = getOidcUserManager()
  if (!manager || !manager.settings.automaticSilentRenew) return null

  try {
    const user = await manager.getUser()
    if (!user?.access_token || user.expired) return null
    if (user.access_token === staleToken) return null

    return adopt(user, expectedSessionId)
  } catch {
    return null
  }
}

/**
 * Whether the library's own renewal could be running right now.
 *
 * automaticSilentRenew calls signinSilent() on a timer that fires this many
 * seconds before expiry, with no promise it shares with this module. Inside
 * that window a renewal started here can race it for the same rotating
 * refresh token; outside it, nothing else is renewing.
 */
const automaticRenewalMayBeRunning = (
  manager: UserManager,
  user: User | null
): boolean => {
  if (!manager.settings.automaticSilentRenew) return false

  const remaining = user?.expires_in
  if (remaining === undefined) return false

  return (
    remaining <= manager.settings.accessTokenExpiringNotificationTimeInSeconds
  )
}

/**
 * Waits for a renewal running elsewhere to settle, returning its token.
 *
 * Losing the refresh token to the automatic renewal surfaces here as
 * invalid_grant before that renewal has stored its replacement, so a single
 * read of the store can miss it. The automatic renewal ends by raising
 * userLoaded on success or silentRenewError on failure; its request is bounded
 * by silentRequestTimeoutInSeconds, which bounds this wait as well.
 */
const renewalSettledElsewhere = (
  manager: UserManager,
  staleToken: string,
  expectedSessionId?: string
): Promise<string | null> => {
  return new Promise(resolve => {
    let settled = false
    let stopLoaded = () => {}
    let stopError = () => {}

    const finish = (token: string | null): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      stopLoaded()
      stopError()
      resolve(token)
    }

    // Subscribed before the store is read, so a renewal that lands in between
    // is seen by one or the other rather than falling through the gap.
    stopLoaded = manager.events.addUserLoaded(user => {
      if (user.access_token && user.access_token !== staleToken) {
        finish(adopt(user, expectedSessionId))
      }
    })
    stopError = manager.events.addSilentRenewError(() => {
      void tokenNewerThan(staleToken, expectedSessionId).then(finish)
    })

    const limitMs = (manager.settings.silentRequestTimeoutInSeconds + 1) * 1000
    // Read only by finish(), which cannot run before this line: every path
    // into it is an event or a promise callback.
    const timer = setTimeout(() => {
      void tokenNewerThan(staleToken, expectedSessionId).then(finish)
    }, limitMs)

    void tokenNewerThan(staleToken, expectedSessionId).then(token => {
      if (token) finish(token)
    })
  })
}

const createIsolatedUserStore = (
  key: string,
  user: User | null
): StateStore => {
  const entries = new Map<string, string>()
  if (user) {
    entries.set(key, user.toStorageString())
  }
  return {
    set: async (k, v) => {
      entries.set(k, v)
    },
    get: async k => entries.get(k) ?? null,
    remove: async k => {
      const prev = entries.get(k) ?? null
      entries.delete(k)
      return prev
    },
    getAllKeys: async () => [...entries.keys()],
  }
}

/**
 * Runs oidc-client-ts silent renewal against a per-renewal in-memory userStore
 * so the library's write-before-return (`storeUser` inside `_useRefreshToken`
 * and `_signin`) cannot overwrite a replacement session in the shared store.
 */
const runSilentRenew = async (
  manager: UserManager,
  currentUser: User | null
): Promise<{ user: User | null; isolated: boolean }> => {
  if (!(manager instanceof UserManager)) {
    const stub = manager as Pick<UserManager, 'signinSilent'>
    return { user: await stub.signinSilent(), isolated: false }
  }

  const key = getUserStoreKey(manager)
  const renewalManager = new UserManager({
    ...(manager.settings as unknown as UserManagerSettings),
    userStore: createIsolatedUserStore(key, currentUser),
    automaticSilentRenew: false,
    monitorSession: false,
  })
  try {
    return { user: await renewalManager.signinSilent(), isolated: true }
  } finally {
    renewalManager.events.unload()
  }
}

const requestRenewal = async (
  staleToken: string,
  expectedSessionId: string
): Promise<RenewalOutcome> => {
  const manager = getOidcUserManager()
  if (!manager) return { status: 'unavailable' }

  // Which route signinSilent() takes decides what a timeout means, and how
  // close the token is to expiry decides whether another renewal can be
  // racing this one, so both are recorded for the catch below.
  let viaIframe = false
  let current: User | null = null

  try {
    const initiatingSession = getStoredAuthSession()
    if (
      !initiatingSession ||
      initiatingSession.mode !== 'oidc' ||
      (expectedSessionId && initiatingSession.id !== expectedSessionId)
    ) {
      return { status: 'unavailable' }
    }

    const isRealManager = manager instanceof UserManager
    let rawSessionUser: string | null = null
    if (isRealManager) {
      // Read the credential bound to this app session id, never the shared
      // provider-user slot that an overlapping Callback sign-in may already
      // have replaced before committing its app session.
      rawSessionUser = getSessionOidcUser(initiatingSession.id)
      if (!rawSessionUser) return { status: 'unavailable' }
      try {
        current = User.fromStorageString(rawSessionUser)
      } catch {
        return { status: 'unavailable' }
      }
    } else {
      const stub = manager as Pick<UserManager, 'getUser'>
      current = await stub.getUser()
    }

    // With a refresh token, signinSilent() calls the token endpoint. Without
    // one it renews through a hidden iframe on /callback, which Callback
    // completes as a silent handshake; that still succeeds wherever the
    // provider allows framing and keeps its own session, so it is attempted
    // rather than refused.
    viaIframe = !current?.refresh_token

    if (current && !doesOidcUserMatchSession(current, initiatingSession)) {
      return { status: 'unavailable' }
    }

    const { user, isolated } = await runSilentRenew(manager, current)
    if (!user?.access_token) return { status: 'unavailable' }

    if (!canAdoptOidcUser(user, expectedSessionId)) {
      return { status: 'unavailable' }
    }

    if (
      isolated &&
      expectedSessionId &&
      getSessionOidcUser(expectedSessionId) !== rawSessionUser
    ) {
      return { status: 'unavailable' }
    }

    const nextProviderUser = isolated ? user.toStorageString() : undefined
    let adopted: string | null = null
    try {
      adopted = isolated
        ? expectedSessionId &&
          updateOidcSessionRenewal(
            expectedSessionId,
            user.access_token,
            user.expires_at,
            nextProviderUser
          )
          ? user.access_token
          : null
        : adopt(user, expectedSessionId)
    } catch (error) {
      if (isolated && expectedSessionId && nextProviderUser) {
        if (!canAdoptOidcUser(user, expectedSessionId)) {
          return { status: 'unavailable' }
        }
        // If storage already persisted the rotated snapshot and only a session
        // subscriber threw, keep the renewal. Otherwise the IdP may have
        // rotated away the previous refresh token, so recover via sign-in.
        if (getSessionOidcUser(expectedSessionId) === nextProviderUser) {
          console.error('OIDC renewal subscriber failed after persist', error)
          adopted = user.access_token
        } else {
          console.error('Could not persist renewed OIDC session', error)
          return { status: 'invalid' }
        }
      } else {
        throw error
      }
    }
    if (!adopted) return { status: 'unavailable' }

    // Mirror into the shared provider store only if the initiating session is
    // still active and the shared slot still holds this session's own prior
    // provider user (so a concurrent Callback write is preserved).
    if (
      isolated &&
      rawSessionUser !== null &&
      canAdoptOidcUser(user, expectedSessionId)
    ) {
      try {
        const sharedNow = await readSharedUserRaw(manager)
        if (
          sharedNow === rawSessionUser &&
          canAdoptOidcUser(user, expectedSessionId)
        ) {
          await manager.storeUser(user)
        }
      } catch (error) {
        console.error('Could not mirror renewed OIDC user', error)
      }
    }

    return { status: 'renewed', token: adopted }
  } catch (error) {
    // A renewal racing the automaticSilentRenew timer can lose the refresh
    // token to it and fail with invalid_grant even though the session is
    // healthy. When that race is possible, wait for the other renewal to
    // finish; otherwise a read of the store is enough. A token revoked
    // mid-session is outside the window and still fails immediately.
    const fatal = isFatal(error)
    const renewedElsewhere =
      fatal && automaticRenewalMayBeRunning(manager, current)
        ? await renewalSettledElsewhere(manager, staleToken, expectedSessionId)
        : await tokenNewerThan(staleToken, expectedSessionId)

    if (renewedElsewhere) {
      return { status: 'renewed', token: renewedElsewhere }
    }

    if (expectedSessionId && getStoredAuthSession()?.id !== expectedSessionId) {
      return { status: 'unavailable' }
    }

    if (fatal) {
      console.error('OIDC session can no longer be renewed', error)
      return { status: 'invalid' }
    }

    // On the refresh-token route a timeout is an ordinary network timeout.
    // On the iframe route, while the browser is online, it means the provider
    // never answered the frame — it refuses to be framed or cannot renew
    // silently — and that will not change on retry. Treating it as transient
    // would keep a session whose token Fineract has already rejected, with
    // every later 401 waiting out the same timeout.
    if (viaIframe && error instanceof ErrorTimeout && navigator.onLine) {
      console.error(
        'OIDC session cannot be renewed: the provider did not answer the silent renewal frame. Granting the offline_access scope enables refresh-token renewal instead.',
        error
      )
      return { status: 'invalid' }
    }

    console.error('OIDC session renewal is temporarily unavailable', error)
    return { status: 'unavailable' }
  }
}

/**
 * In-flight renewal, shared so that a burst of concurrent 401s produces one
 * request to the provider rather than one per failed call.
 */
let renewal: { sessionId?: string; promise: Promise<RenewalOutcome> } | null =
  null

const DEFAULT_RENEWAL_TIMEOUT_MS = 15_000

const getRenewalDeadlineMs = (): number => {
  const manager = getOidcUserManager()
  const configured = manager?.settings?.silentRequestTimeoutInSeconds
  if (typeof configured === 'number' && configured > 0) {
    return Math.min(DEFAULT_RENEWAL_TIMEOUT_MS, (configured + 2) * 1000)
  }
  return DEFAULT_RENEWAL_TIMEOUT_MS
}

/**
 * Renews the access token that `staleToken` superseded.
 *
 * Returns the replacement, or says whether the session is beyond recovery or
 * merely unreachable for the moment.
 */
export const renewOidcSession = async (
  staleToken: string,
  expectedSessionId: string | undefined = getStoredAuthSession()?.id
): Promise<RenewalOutcome> => {
  if (!expectedSessionId) return { status: 'unavailable' }
  const alreadyRenewed = await tokenNewerThan(staleToken, expectedSessionId)
  if (alreadyRenewed) return { status: 'renewed', token: alreadyRenewed }

  if (renewal && renewal.sessionId === expectedSessionId) {
    return renewal.promise
  }

  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  if (!locks) {
    // Without cross-tab mutual exclusion, require interactive sign-in instead
    // of letting several tabs spend the same provider refresh credential.
    return { status: 'invalid' }
  }

  const waitForLock = new AbortController()
  const attempt = locks
    .request(
      `mifos-oidc-renew:${expectedSessionId}`,
      { signal: waitForLock.signal },
      async (): Promise<RenewalOutcome> => {
        if (
          waitForLock.signal.aborted ||
          getStoredAuthSession()?.id !== expectedSessionId
        ) {
          return { status: 'unavailable' }
        }

        const refreshed = await tokenNewerThan(staleToken, expectedSessionId)
        if (refreshed) return { status: 'renewed', token: refreshed }
        if (waitForLock.signal.aborted) return { status: 'unavailable' }

        // Keep the lock until the provider settles, even after the caller's
        // deadline. A late response can still publish for its owning session.
        return requestRenewal(staleToken, expectedSessionId)
      }
    )
    .catch((): RenewalOutcome => ({ status: 'unavailable' }))

  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<RenewalOutcome>(resolve => {
    timer = setTimeout(() => {
      // Web Locks only aborts waiting requests. An acquired lock remains held
      // until its callback finishes.
      waitForLock.abort()
      resolve({ status: 'unavailable' })
    }, getRenewalDeadlineMs())
  })
  const bounded = Promise.race([attempt, deadline]).finally(() => {
    clearTimeout(timer)
    if (renewal?.promise === bounded) renewal = null
  })
  renewal = { sessionId: expectedSessionId, promise: bounded }

  return bounded
}

subscribeToRenewals()
