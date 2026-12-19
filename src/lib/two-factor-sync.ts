/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  AUTH_SESSION_KEY,
  getAuthToken,
  getStoredAuthSession,
  getStoredTwoFactorToken,
  notifyAuthSessionChange,
  setTwoFactorToken,
} from '@/lib/http-client'
import { clearPendingRenewal, getPendingRenewal } from '@/lib/password-renewal'
import {
  clearPendingVerification,
  getPendingVerification,
} from '@/lib/two-factor'

/**
 * Shares a two-factor token kept in sessionStorage (signed in without
 * "Remember me") between the tabs of one browser session, the way the
 * Angular web app's SessionSyncService does. Without it, every new tab would
 * ask for a new one-time code.
 *
 * A token is only handed over and adopted for the exact same active
 * authenticated session (session id, target and Basic credential), so a tab
 * never receives a token from a retired or different session.
 */
const CHANNEL_NAME = 'mifos-two-factor'
const TOKEN_KEY = 'mifosTwoFactorToken'

type SyncMessage =
  | { type: 'REQUEST_TOKEN'; sessionId: string; authorization: string }
  | {
      type: 'PROVIDE_TOKEN'
      sessionId: string
      authorization: string
      token: string
      validTo: number
    }

let channel: BroadcastChannel | null = null

const hasSessionToken = (sessionId: string): boolean =>
  typeof sessionStorage !== 'undefined' &&
  !!sessionStorage.getItem(`${TOKEN_KEY}:${sessionId}`) &&
  !!getStoredTwoFactorToken(sessionId)

/** Starts answering other tabs. Safe to call more than once. */
export const startTwoFactorSync = (): void => {
  if (channel || typeof BroadcastChannel === 'undefined') return
  channel = new BroadcastChannel(CHANNEL_NAME)

  channel.addEventListener('message', (event: MessageEvent<SyncMessage>) => {
    const message = event.data
    const session = getStoredAuthSession()
    const authorization = getAuthToken()
    if (!message || !session || session.mode !== 'basic' || !authorization) {
      return
    }

    if (
      message.type === 'REQUEST_TOKEN' &&
      message.sessionId === session.id &&
      message.authorization === authorization &&
      hasSessionToken(session.id)
    ) {
      const stored = getStoredTwoFactorToken(session.id)
      if (!stored || stored.sessionId !== session.id) return
      channel?.postMessage({
        type: 'PROVIDE_TOKEN',
        sessionId: session.id,
        authorization,
        token: stored.token,
        validTo: stored.validTo,
      } satisfies SyncMessage)
    }
  })

  // Another tab signed out or replaced the session: drop any tab-scoped copy
  // and cancel pending in-memory sign-in steps tied to the old session.
  window.addEventListener('storage', event => {
    if (event.key !== AUTH_SESSION_KEY && event.key !== null) {
      return
    }
    let previousId: string | undefined
    try {
      previousId = event.oldValue ? JSON.parse(event.oldValue).id : undefined
    } catch {
      // A malformed previous record cannot own a tab token.
    }
    const currentId = getStoredAuthSession()?.id ?? null
    if (previousId !== currentId) {
      const verification = getPendingVerification()
      if (
        verification &&
        (event.key === null ||
          verification.sessionId === previousId ||
          (previousId === undefined && verification.sessionId !== currentId))
      ) {
        clearPendingVerification(verification)
      }
      const renewal = getPendingRenewal()
      if (
        renewal &&
        (event.key === null ||
          renewal.sessionId === previousId ||
          (previousId === undefined && renewal.sessionId !== currentId))
      ) {
        clearPendingRenewal(renewal)
      }
      if (previousId && typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(`${TOKEN_KEY}:${previousId}`)
      }
    }
    notifyAuthSessionChange()
  })
}

/**
 * Asks the other tabs for their token for the active session. Resolves true
 * once one is stored here, or false when no tab answers in time or the active
 * session changed while waiting.
 */
export const requestSharedTwoFactorToken = (
  timeoutMs = 500
): Promise<boolean> => {
  const session = getStoredAuthSession()
  const authorization = getAuthToken()
  if (
    typeof BroadcastChannel === 'undefined' ||
    !session ||
    session.mode !== 'basic' ||
    !authorization
  ) {
    return Promise.resolve(false)
  }

  const startedSessionId = session.id

  return new Promise(resolve => {
    const listener = new BroadcastChannel(CHANNEL_NAME)
    const finish = (result: boolean) => {
      window.clearTimeout(timer)
      listener.close()
      resolve(result)
    }
    const timer = window.setTimeout(() => finish(false), timeoutMs)

    listener.addEventListener('message', (event: MessageEvent<SyncMessage>) => {
      const message = event.data
      const current = getStoredAuthSession()
      if (
        !current ||
        current.mode !== 'basic' ||
        current.id !== startedSessionId
      ) {
        finish(false)
        return
      }
      if (
        message?.type === 'PROVIDE_TOKEN' &&
        message.sessionId === startedSessionId &&
        message.authorization === getAuthToken() &&
        typeof message.token === 'string' &&
        message.token.length > 0 &&
        typeof message.validTo === 'number' &&
        message.validTo > Date.now()
      ) {
        try {
          finish(
            setTwoFactorToken(
              message.token,
              message.validTo,
              false,
              startedSessionId
            )
          )
        } catch {
          finish(false)
        }
      }
    })

    listener.postMessage({
      type: 'REQUEST_TOKEN',
      sessionId: startedSessionId,
      authorization,
    } satisfies SyncMessage)
  })
}
