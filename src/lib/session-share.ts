/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  clearSessionCopy,
  discardStaleSession,
  SESSION_ID,
  SESSION_KEYS,
  watchSessionChanges,
} from './sign-in-store'
import { hasSession } from '@/lib/http-client'

/**
 * Shares a password sign-in kept in sessionStorage (signed in without
 * "Remember me") with a new tab of the same browser session, the way the
 * Angular web app's SessionSyncService does. sessionStorage belongs to one
 * tab, so without this every new tab would open the sign-in page. A
 * remembered sign-in is in localStorage, which every tab already reads.
 *
 * BroadcastChannel only reaches pages of the same origin.
 */
const CHANNEL_NAME = 'mifos-session'

type SyncMessage =
  | { type: 'REQUEST_SESSION' }
  | { type: 'PROVIDE_SESSION'; items: Record<string, string> }

let channel: BroadcastChannel | null = null

const supported = (): boolean =>
  typeof BroadcastChannel !== 'undefined' &&
  typeof sessionStorage !== 'undefined'

/** Starts answering new tabs. Safe to call more than once. */
export const startSessionShare = (onSessionEnded?: () => void): void => {
  if (channel || !supported()) return
  channel = new BroadcastChannel(CHANNEL_NAME)

  watchSessionChanges(onSessionEnded)

  channel.addEventListener('message', (event: MessageEvent<SyncMessage>) => {
    if (event.data?.type !== 'REQUEST_SESSION') return
    // A request may arrive before the storage event for a sign-out.
    if (discardStaleSession()) return
    if (
      !sessionStorage.getItem(SESSION_ID) ||
      !sessionStorage.getItem('mifosToken')
    )
      return

    const items: Record<string, string> = {}
    for (const key of SESSION_KEYS) {
      const value = sessionStorage.getItem(key)
      if (value !== null) items[key] = value
    }
    channel?.postMessage({
      type: 'PROVIDE_SESSION',
      items,
    } satisfies SyncMessage)
  })
}

/**
 * For a tab that opens without a sign-in: asks the other tabs for theirs.
 * Resolves true once one is stored here, or false when this tab already has
 * a sign-in or no tab answers in time.
 */
export const requestSharedSession = (timeoutMs = 300): Promise<boolean> => {
  if (!supported() || hasSession()) return Promise.resolve(false)

  const id = localStorage.getItem(SESSION_ID)
  if (!id) return Promise.resolve(false)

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
      if (message?.type !== 'PROVIDE_SESSION' || !message.items) return
      const token = message.items.mifosToken
      // Signed in here meanwhile: that sign-in wins.
      if (typeof token !== 'string' || !token || hasSession()) return
      if (
        message.items[SESSION_ID] !== id ||
        localStorage.getItem(SESSION_ID) !== id
      )
        return
      try {
        // Commit the credential last. A quota failure must leave no partial user.
        for (const key of SESSION_KEYS) {
          const value = message.items[key]
          if (typeof value === 'string') sessionStorage.setItem(key, value)
          else sessionStorage.removeItem(key)
        }
      } catch {
        clearSessionCopy()
        finish(false)
        return
      }
      finish(true)
    })

    listener.postMessage({ type: 'REQUEST_SESSION' } satisfies SyncMessage)
  })
}
