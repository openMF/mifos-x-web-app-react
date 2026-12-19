/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { RequestTarget } from '@/lib/http-client'

const targetKey = (target: RequestTarget): string =>
  `${target.server}\0${target.tenant}`

const pendingWrites = new Map<string, Set<Promise<void>>>()
const listeners = new Set<(key: string) => void>()

const notify = (key: string): void => {
  for (const listener of listeners) {
    listener(key)
  }
}

/**
 * Tracks an in-flight currency PUT outside the wizard component so a new run
 * targeting the same server and tenant waits for it to settle and reloads
 * before allowing another full-list replacement.
 */
export const trackCurrencyWrite = (
  target: RequestTarget,
  promise: Promise<unknown>
): void => {
  const key = targetKey(target)
  let active = pendingWrites.get(key)
  if (!active) {
    active = new Set()
    pendingWrites.set(key, active)
  }
  const tracked = promise.then(
    () => undefined,
    () => undefined
  )
  active.add(tracked)
  void tracked.finally(() => {
    const current = pendingWrites.get(key)
    if (!current) return
    current.delete(tracked)
    if (current.size === 0) {
      pendingWrites.delete(key)
    }
    notify(key)
  })
}

export const hasPendingCurrencyWrite = (target: RequestTarget): boolean => {
  const active = pendingWrites.get(targetKey(target))
  return Boolean(active && active.size > 0)
}

export const subscribeCurrencyWrites = (
  target: RequestTarget,
  callback: () => void
): (() => void) => {
  const key = targetKey(target)
  const listener = (changedKey: string) => {
    if (changedKey === key) callback()
  }
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Clears module-level locks between unit tests. */
export const resetCurrencyWriteLocksForTests = (): void => {
  pendingWrites.clear()
  listeners.clear()
}
