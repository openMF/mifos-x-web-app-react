/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/** Legacy sessionStorage keys cleared defensively on logout. */
export const TENANT_MASTER_CREDENTIALS_KEY = 'mifosXTenantMasterCredentials'
export const TENANT_MASTER_USERNAME_KEY = 'mifosXTenantMasterUsername'

/** localStorage key carrying the latest cross-tab app logout marker. */
export const TENANT_MASTER_LOGOUT_EPOCH_KEY = 'mifosTenantMasterLogoutEpoch'

/** BroadcastChannel name for immediate cross-tab master session clearing. */
export const TENANT_MASTER_CHANNEL_NAME = 'mifos-tenant-master-session'

let sessionGeneration = 0
let lastBroadcastEpoch: string | null = null
const listeners = new Set<() => void>()

export const getMasterSessionGeneration = (): number => sessionGeneration

export const readMasterLogoutEpoch = (): string | null => {
  try {
    return localStorage.getItem(TENANT_MASTER_LOGOUT_EPOCH_KEY)
  } catch {
    return null
  }
}

const clearLegacyMasterStorage = (): void => {
  try {
    sessionStorage.removeItem(TENANT_MASTER_CREDENTIALS_KEY)
    sessionStorage.removeItem(TENANT_MASTER_USERNAME_KEY)
  } catch {
    // Ignore storage errors on sign-out
  }
}

const nextEpoch = (): string =>
  `${Date.now()}-${sessionGeneration}-${Math.random().toString(36).slice(2)}`

const broadcastLogout = (epoch: string): void => {
  lastBroadcastEpoch = epoch
  try {
    localStorage.setItem(TENANT_MASTER_LOGOUT_EPOCH_KEY, epoch)
  } catch {
    // localStorage may be unavailable; BroadcastChannel and local listeners still run
  }
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const channel = new BroadcastChannel(TENANT_MASTER_CHANNEL_NAME)
      channel.postMessage({ type: 'logout', epoch })
      channel.close()
    } catch {
      // Ignore BroadcastChannel errors
    }
  }
}

/**
 * Synchronously invalidates every live master session and pending sign-in
 * attempt in this tab, and (by default) signals other open tabs to do the same.
 */
export const invalidateMasterSessions = (options?: {
  broadcast?: boolean
  epoch?: string | null
}): void => {
  sessionGeneration += 1
  clearLegacyMasterStorage()

  if (options?.broadcast !== false) {
    broadcastLogout(nextEpoch())
  } else if (options?.epoch !== undefined) {
    lastBroadcastEpoch = options.epoch
  }

  for (const listener of listeners) {
    listener()
  }
}

/**
 * Subscribes a live master session provider to local invalidations, cross-tab
 * logout messages (`BroadcastChannel` + `storage`), and epoch checks when a
 * backgrounded tab becomes visible or regains focus.
 */
export const subscribeMasterSessionInvalidation = (
  listener: () => void
): (() => void) => {
  listeners.add(listener)
  let seenEpoch = readMasterLogoutEpoch() ?? lastBroadcastEpoch

  const triggerIfEpochChanged = (incomingEpoch?: string | null) => {
    const current = incomingEpoch ?? readMasterLogoutEpoch()
    if (current && current !== seenEpoch && current !== lastBroadcastEpoch) {
      seenEpoch = current
      invalidateMasterSessions({ broadcast: false, epoch: current })
    }
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key === TENANT_MASTER_LOGOUT_EPOCH_KEY) {
      triggerIfEpochChanged(event.newValue)
    }
  }

  const onVisibilityOrFocus = () => {
    if (
      typeof document === 'undefined' ||
      document.visibilityState === 'visible'
    ) {
      triggerIfEpochChanged()
    }
  }

  let channel: BroadcastChannel | null = null
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(TENANT_MASTER_CHANNEL_NAME)
      channel.onmessage = (event: MessageEvent) => {
        const data = event.data as { type?: string; epoch?: string } | null
        if (data?.type === 'logout') {
          if (
            data.epoch &&
            (data.epoch === seenEpoch || data.epoch === lastBroadcastEpoch)
          ) {
            return
          }
          seenEpoch = data.epoch ?? seenEpoch
          invalidateMasterSessions({ broadcast: false, epoch: seenEpoch })
        }
      }
    } catch {
      channel = null
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', onVisibilityOrFocus)
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityOrFocus)
  }

  return () => {
    listeners.delete(listener)
    channel?.close()
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('focus', onVisibilityOrFocus)
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityOrFocus)
    }
  }
}
