/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  PINNED_REPORTS_LIMIT,
  pinnedReportsOwner,
  pinnedReportsStorageKey,
  usePinnedReports,
} from '../use-pinned-reports'

const TENANT_KEY = 'mifosTenant'
const USER_KEY = 'mifosUser'

/** Signs a user in the way the password login leaves it in storage. */
const signIn = (username: string, tenant = 'default') => {
  localStorage.setItem(TENANT_KEY, tenant)
  localStorage.setItem(USER_KEY, JSON.stringify({ userId: 1, username }))
}

const stored = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null')

/** Another tab writes storage; the browser tells this tab with an event. */
const otherTab = (write: () => void) =>
  act(() => {
    write()
    window.dispatchEvent(new StorageEvent('storage'))
  })

describe('pinnedReportsStorageKey', () => {
  it('builds a key per tenant and user', () => {
    expect(pinnedReportsStorageKey('default', 'mifos')).toBe(
      'mifosx.reports.pinned.default.mifos'
    )
  })

  it('has no key without a username', () => {
    expect(pinnedReportsStorageKey('default')).toBeNull()
  })
})

describe('usePinnedReports', () => {
  const key = 'mifosx.reports.pinned.default.mifos'

  beforeEach(() => {
    localStorage.clear()
    signIn('mifos')
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('pins and unpins and persists to the user key', () => {
    const { result } = renderHook(() => usePinnedReports())

    act(() => result.current.togglePin(4))
    act(() => result.current.togglePin(9))

    expect(result.current.pinnedIds).toEqual([4, 9])
    expect(result.current.isPinned(4)).toBe(true)
    expect(stored(key)).toEqual([4, 9])

    act(() => result.current.togglePin(4))

    expect(result.current.pinnedIds).toEqual([9])
    expect(result.current.isPinned(4)).toBe(false)
    expect(stored(key)).toEqual([9])
  })

  it('ignores a seventh pin', () => {
    const { result } = renderHook(() => usePinnedReports())

    for (let id = 1; id <= PINNED_REPORTS_LIMIT; id++) {
      act(() => result.current.togglePin(id))
    }
    expect(result.current.limitReached).toBe(true)

    act(() => result.current.togglePin(7))

    expect(result.current.pinnedIds).toEqual([1, 2, 3, 4, 5, 6])
    expect(stored(key)).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('ignores a report without an id', () => {
    const { result } = renderHook(() => usePinnedReports())

    act(() => result.current.togglePin(undefined))

    expect(result.current.pinnedIds).toEqual([])
    expect(result.current.isPinned(undefined)).toBe(false)
  })

  it('reads corrupt storage as no pins', () => {
    localStorage.setItem(key, '{not json')

    const { result } = renderHook(() => usePinnedReports())

    expect(result.current.pinnedIds).toEqual([])
  })

  it('keeps only unique numbers, at most six', () => {
    localStorage.setItem(
      key,
      JSON.stringify([3, '4', 3, null, 5, 6, 7, 8, 9, 10, 11])
    )

    const { result } = renderHook(() => usePinnedReports())

    expect(result.current.pinnedIds).toEqual([3, 5, 6, 7, 8, 9])
  })

  it('keeps working when storage throws', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    const { result } = renderHook(() => usePinnedReports())

    act(() => result.current.togglePin(2))

    expect(result.current.pinnedIds).toEqual([2])
  })

  it('keepOnly drops ids of reports that no longer exist', () => {
    localStorage.setItem(key, JSON.stringify([1, 2, 3]))
    const { result } = renderHook(() => usePinnedReports())

    act(() => result.current.keepOnly([1, 3, 8], pinnedReportsOwner()))

    expect(result.current.pinnedIds).toEqual([1, 3])
    expect(stored(key)).toEqual([1, 3])
  })

  it('does not read another user pins', () => {
    localStorage.setItem(key, JSON.stringify([1, 2]))
    localStorage.setItem(
      'mifosx.reports.pinned.other-tenant.mifos',
      JSON.stringify([5])
    )
    signIn('teller')

    const { result } = renderHook(() => usePinnedReports())
    expect(result.current.pinnedIds).toEqual([])

    signIn('mifos', 'other-tenant')
    const { result: other } = renderHook(() => usePinnedReports())
    expect(other.current.pinnedIds).toEqual([5])
  })

  it('keeps pins only in memory without a username', () => {
    localStorage.removeItem(USER_KEY)
    const { result } = renderHook(() => usePinnedReports())

    act(() => result.current.togglePin(4))

    expect(result.current.pinnedIds).toEqual([4])
    expect(
      Object.keys(localStorage).filter(k => k.startsWith('mifosx.reports'))
    ).toEqual([])
  })

  it('keeps a pin made in another tab when pinning here', () => {
    const { result } = renderHook(() => usePinnedReports())
    localStorage.setItem(key, JSON.stringify([5]))

    act(() => result.current.togglePin(4))

    expect(stored(key)).toEqual([5, 4])
    expect(result.current.pinnedIds).toEqual([5, 4])
  })

  it('does not restore a pin another tab removed', () => {
    localStorage.setItem(key, JSON.stringify([1, 2]))
    const { result } = renderHook(() => usePinnedReports())
    localStorage.setItem(key, JSON.stringify([2]))

    act(() => result.current.togglePin(3))

    expect(stored(key)).toEqual([2, 3])
  })

  it('applies the limit to pins made in other tabs', () => {
    const { result } = renderHook(() => usePinnedReports())
    localStorage.setItem(key, JSON.stringify([1, 2, 3, 4, 5, 6]))

    act(() => result.current.togglePin(7))

    expect(stored(key)).toEqual([1, 2, 3, 4, 5, 6])
    expect(result.current.pinnedIds).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('shows pins changed in another tab', () => {
    localStorage.setItem(key, JSON.stringify([1]))
    const { result } = renderHook(() => usePinnedReports())

    otherTab(() => localStorage.setItem(key, JSON.stringify([1, 2])))

    expect(result.current.pinnedIds).toEqual([1, 2])
  })

  it('follows a sign-in in another tab', () => {
    localStorage.setItem(key, JSON.stringify([1]))
    const { result } = renderHook(() => usePinnedReports())

    otherTab(() => signIn('teller'))
    expect(result.current.pinnedIds).toEqual([])

    act(() => result.current.togglePin(3))

    expect(stored('mifosx.reports.pinned.default.teller')).toEqual([3])
    expect(stored(key)).toEqual([1])
  })

  it('keepOnly ignores a report list fetched for someone else', () => {
    localStorage.setItem(key, JSON.stringify([1, 2]))
    const { result } = renderHook(() => usePinnedReports())
    const owner = pinnedReportsOwner()

    otherTab(() => signIn('teller'))
    localStorage.setItem(
      'mifosx.reports.pinned.default.teller',
      JSON.stringify([7, 8])
    )
    act(() => result.current.keepOnly([1], owner))

    expect(stored(key)).toEqual([1, 2])
    expect(stored('mifosx.reports.pinned.default.teller')).toEqual([7, 8])
  })
})
