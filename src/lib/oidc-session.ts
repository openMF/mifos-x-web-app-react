/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { ErrorResponse, ErrorTimeout, User } from 'oidc-client-ts'
import type { UserManager } from 'oidc-client-ts'

import { clearOidcToken, getOidcToken, setOidcToken } from '@/lib/http-client'
import { getOidcUserManager } from '@/lib/oidc-config'

/**
 * Whether a validated OIDC session exists.
 *
 * The callback route deliberately withholds the access token from storage
 * until Fineract has accepted it, so that an unvalidated token can never
 * survive into a reload. The userLoaded subscription below has to respect
 * that: it refreshes a session that is already established, and stays out of
 * the way while one is still being established.
 *
 * Seeded from storage so a reload mid-session is recognised as established.
 */
let sessionEstablished = getOidcToken() !== null

/** Called by the callback route once Fineract has accepted the token. */
export const markOidcSessionEstablished = (): void => {
  sessionEstablished = true
}

/**
 * Whether there is a session to renew at all.
 *
 * Guards the 401 handler as well as the subscription below. The token the
 * callback route sends to /userdetails is a bearer credential that Fineract
 * has not accepted yet, so a 401 there means the sign-in was rejected, not
 * that a session lapsed — renewing in response would store exactly the token
 * the validation just refused.
 */
export const isOidcSessionEstablished = (): boolean => sessionEstablished

/**
 * Counts the sign-outs in this browser. It is stored, because the other tabs
 * need to tell a sign-out from a token that only expired: both remove the
 * mirrored token, but an expired session can still be renewed.
 */
export const SIGN_OUTS_KEY = 'mifosOidcSignOuts'

/**
 * A renewal records this before asking the provider, so one that was already
 * waiting when the user signed out (here or in another tab) can tell its
 * result belongs to a session that is gone. Read from storage each time, as
 * the other tab's storage event may still be on its way.
 */
const signOutCount = (): number =>
  Number(localStorage.getItem(SIGN_OUTS_KEY) ?? 0)

/**
 * Tells every tab that the user signed out. Call it after the token is
 * cleared, so a tab that reacts to it no longer finds a session. The stored
 * user is left alone, because the sign-out at the provider still reads it.
 */
export const markOidcSessionEnded = (): void => {
  localStorage.setItem(SIGN_OUTS_KEY, String(signOutCount() + 1))
  sessionEstablished = false
}

/**
 * Forgets the session in this tab, without telling the others.
 *
 * Clearing the mirrored token is not enough: oidc-client-ts keeps its own
 * copy, including the refresh token, and a full page navigation would rebuild
 * the provider from it. Signing out at the provider is separate again, and
 * belongs to the sign-out flow rather than to a failed renewal.
 */
export const forgetOidcSession = async (): Promise<void> => {
  sessionEstablished = false
  clearOidcToken()

  try {
    await getOidcUserManager()?.removeUser()
  } catch (error) {
    console.error('Could not clear the stored OIDC user', error)
  }
}

/** Forgets the session in every tab. */
export const endOidcSession = async (): Promise<void> => {
  const forgotten = forgetOidcSession()
  markOidcSessionEnded()
  await forgotten
}

/**
 * Removes the user a renewal stored after the session it belonged to ended.
 *
 * oidc-client-ts stores a renewed user before raising userLoaded or resolving
 * signinSilent(), so a renewal that outlived the session puts back the
 * credentials endOidcSession removed. The store is shared between tabs, so it
 * is cleared only while it still holds that renewal's user, never a login made
 * since. removeUser() would leave a gap between that check and the removal in
 * which a new login can be stored, so both happen here without an await.
 */
const discardRenewedUser = async (
  manager: UserManager,
  user: User
): Promise<void> => {
  try {
    const { authority, client_id } = manager.settings
    const key = `oidc.user:${authority}:${client_id}`
    const stored = localStorage.getItem(key)
    if (!stored) return
    if (User.fromStorageString(stored).access_token !== user.access_token) {
      return
    }
    localStorage.removeItem(key)
    await manager.events.unload()
  } catch (error) {
    console.error('Could not clear the stored OIDC user', error)
  }
}

let subscribed = false

/** The sign-out count when the renewal that is still running started. */
let renewalStartedAt: number | null = null

/**
 * Mirrors renewed tokens into the store that getAuthHeaders() reads.
 *
 * oidc-client-ts renews on its own schedule and writes only to its own store,
 * so without this the app would keep sending the superseded token until it
 * expired.
 */
const subscribeToRenewals = (): void => {
  const manager = getOidcUserManager()
  if (!manager || subscribed) return

  subscribed = true

  // automaticSilentRenew starts its renewal from this event, and the library
  // waits for that renewal before it calls the next handler. It added its own
  // when the manager was built, so it is restarted to come after this one.
  manager.stopSilentRenew()
  manager.events.addAccessTokenExpiring(() => {
    renewalStartedAt = signOutCount()
  })
  if (manager.settings.automaticSilentRenew) manager.startSilentRenew()

  manager.events.addUserLoaded(user => {
    const startedAt = renewalStartedAt
    renewalStartedAt = null
    if (startedAt !== null && startedAt !== signOutCount()) {
      void discardRenewedUser(manager, user)
      return
    }
    if (!sessionEstablished || !user.access_token) return
    setOidcToken(user.access_token, user.expires_at)
  })

  manager.events.addSilentRenewError(error => {
    renewalStartedAt = null
    // Not fatal on its own: the token is still valid until it expires, and a
    // request that outlives it recovers through the 401 handler in lib/axios.
    console.error('OIDC silent renewal failed', error)
  })
}

subscribeToRenewals()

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

/** Stores a renewed user and returns its access token. */
const adopt = (user: User): string => {
  setOidcToken(user.access_token, user.expires_at)
  return user.access_token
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
  startedAt = signOutCount()
): Promise<string | null> => {
  const manager = getOidcUserManager()
  if (!manager) return null

  try {
    const user = await manager.getUser()
    if (startedAt !== signOutCount()) return null
    if (!user?.access_token || user.expired) return null
    if (user.access_token === staleToken) return null

    return adopt(user)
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
  startedAt: number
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
      if (startedAt !== signOutCount()) {
        finish(null)
      } else if (user.access_token && user.access_token !== staleToken) {
        finish(adopt(user))
      }
    })
    stopError = manager.events.addSilentRenewError(() => {
      void tokenNewerThan(staleToken, startedAt).then(finish)
    })

    const limitMs = (manager.settings.silentRequestTimeoutInSeconds + 1) * 1000
    // Read only by finish(), which cannot run before this line: every path
    // into it is an event or a promise callback.
    const timer = setTimeout(() => {
      void tokenNewerThan(staleToken, startedAt).then(finish)
    }, limitMs)

    void tokenNewerThan(staleToken, startedAt).then(token => {
      if (token) finish(token)
    })
  })
}

const requestRenewal = async (staleToken: string): Promise<RenewalOutcome> => {
  const manager = getOidcUserManager()
  if (!manager) return { status: 'unavailable' }

  // Which route signinSilent() takes decides what a timeout means, and how
  // close the token is to expiry decides whether another renewal can be
  // racing this one, so both are recorded for the catch below.
  let viaIframe = false
  let current: User | null = null
  const startedAt = signOutCount()

  try {
    // With a refresh token, signinSilent() calls the token endpoint. Without
    // one it renews through a hidden iframe on /callback, which Callback
    // completes as a silent handshake; that still succeeds wherever the
    // provider allows framing and keeps its own session, so it is attempted
    // rather than refused.
    current = await manager.getUser()
    viaIframe = !current?.refresh_token

    renewalStartedAt = startedAt
    const user = await manager.signinSilent()
    // Signed out while the provider answered: storing this token would sign
    // the browser back in, so drop it and let the request fail.
    if (startedAt !== signOutCount()) {
      if (user) await discardRenewedUser(manager, user)
      return { status: 'unavailable' }
    }
    if (!user?.access_token) return { status: 'unavailable' }

    return { status: 'renewed', token: adopt(user) }
  } catch (error) {
    if (startedAt !== signOutCount()) return { status: 'unavailable' }

    // A renewal racing the automaticSilentRenew timer can lose the refresh
    // token to it and fail with invalid_grant even though the session is
    // healthy. When that race is possible, wait for the other renewal to
    // finish; otherwise a read of the store is enough. A token revoked
    // mid-session is outside the window and still fails immediately.
    const fatal = isFatal(error)
    const renewedElsewhere =
      fatal && automaticRenewalMayBeRunning(manager, current)
        ? await renewalSettledElsewhere(manager, staleToken, startedAt)
        : await tokenNewerThan(staleToken, startedAt)

    if (startedAt !== signOutCount()) return { status: 'unavailable' }

    if (renewedElsewhere) {
      return { status: 'renewed', token: renewedElsewhere }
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
let renewal: Promise<RenewalOutcome> | null = null

/**
 * Renews the access token that `staleToken` superseded.
 *
 * Returns the replacement, or says whether the session is beyond recovery or
 * merely unreachable for the moment.
 */
export const renewOidcSession = async (
  staleToken: string
): Promise<RenewalOutcome> => {
  const alreadyRenewed = await tokenNewerThan(staleToken)
  if (alreadyRenewed) return { status: 'renewed', token: alreadyRenewed }

  if (renewal) return renewal

  renewal = requestRenewal(staleToken).finally(() => {
    renewal = null
  })

  return renewal
}
