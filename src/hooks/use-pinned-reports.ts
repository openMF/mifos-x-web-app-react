/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

import { getSignedInUser, getTenantId } from '@/lib/http-client'
import { getStoredUserDetails } from '@/lib/user-details'

/** How many reports can be pinned, as in the Angular web app. */
export const PINNED_REPORTS_LIMIT = 6

const KEY_PREFIX = 'mifosx.reports.pinned'

/**
 * Where a user's pins are kept. Report ids come from each tenant's own
 * database, so pins are kept per tenant and user: on a shared computer one
 * officer's pins never point another officer, or another tenant, at the
 * wrong report. Without a known username there is no key, and pins are kept
 * in memory only rather than in a list every such session would share.
 */
export const pinnedReportsStorageKey = (
  tenant: string,
  username?: string
): string | null => (username ? `${KEY_PREFIX}.${tenant}.${username}` : null)

/**
 * The key of whoever is signed in now. Read again on every action, because
 * another tab can sign in as someone else while this page stays open.
 */
export const pinnedReportsOwner = (): string | null =>
  pinnedReportsStorageKey(
    getTenantId(),
    getStoredUserDetails()?.username ?? getSignedInUser()?.username
  )

/** Unique report ids, at most the limit. Anything else in storage is dropped. */
const readPinned = (key: string | null): number[] => {
  if (!key) return []
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (!Array.isArray(parsed)) return []
    const ids = parsed.filter(
      (value): value is number => typeof value === 'number'
    )
    return [...new Set(ids)].slice(0, PINNED_REPORTS_LIMIT)
  } catch {
    return []
  }
}

const writePinned = (key: string | null, ids: number[]) => {
  if (!key) return
  try {
    localStorage.setItem(key, JSON.stringify(ids))
  } catch {
    // Storage can be unavailable (private mode, quota): the pins still work
    // until the page is reloaded.
  }
}

/** The reports the signed-in user has pinned, in the order they pinned them. */
export const usePinnedReports = () => {
  const [pinnedIds, setPinnedIds] = useState(() =>
    readPinned(pinnedReportsOwner())
  )
  // The latest list, so changes start from it even before React re-renders.
  const latest = useRef(pinnedIds)
  const ownerRef = useRef(pinnedReportsOwner())

  const show = useCallback((ids: number[]) => {
    latest.current = ids
    setPinnedIds(ids)
  }, [])

  /**
   * The current owner's list as stored now, so a change made here keeps what
   * other tabs saved. Without an owner the list only lives in this page.
   */
  const current = useCallback(() => {
    const owner = pinnedReportsOwner()
    if (owner !== ownerRef.current) {
      ownerRef.current = owner
      return readPinned(owner)
    }
    return owner ? readPinned(owner) : latest.current
  }, [])

  // Another tab pinned, unpinned or signed in as someone else.
  useEffect(() => {
    const refresh = () => show(current())
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [current, show])

  const isPinned = (id?: number) => id !== undefined && pinnedIds.includes(id)

  const limitReached = pinnedIds.length >= PINNED_REPORTS_LIMIT

  /** Pins a report, or unpins it when it is pinned. Does nothing at the limit. */
  const togglePin = (id?: number) => {
    if (id === undefined) return
    const ids = current()
    let next = ids
    if (ids.includes(id)) {
      next = ids.filter(pinned => pinned !== id)
    } else if (ids.length < PINNED_REPORTS_LIMIT) {
      next = [...ids, id]
    }
    if (next !== ids) writePinned(ownerRef.current, next)
    show(next)
  }

  /**
   * Forgets pins of reports that no longer exist, so they stop counting
   * against the limit. Call it with every report id there is, and with the
   * owner read before the list was requested: a list fetched for someone
   * else never changes the pins of whoever is signed in now.
   */
  const keepOnly = useCallback(
    (validIds: number[], owner: string | null) => {
      const ids = current()
      if (owner !== ownerRef.current) return
      const next = ids.filter(id => validIds.includes(id))
      if (next.length !== ids.length) writePinned(owner, next)
      show(next)
    },
    [current, show]
  )

  return { pinnedIds, isPinned, togglePin, keepOnly, limitReached }
}
