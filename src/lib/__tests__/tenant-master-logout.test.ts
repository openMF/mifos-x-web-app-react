// @vitest-environment jsdom
/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  TENANT_MASTER_CHANNEL_NAME,
  TENANT_MASTER_LOGOUT_EPOCH_KEY,
  invalidateMasterSessions,
  subscribeMasterSessionInvalidation,
} from '../tenant-master-logout'

describe('tenant-master-logout', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  afterEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('invalidates subscribers on storage event from another tab', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeMasterSessionInvalidation(listener)

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: TENANT_MASTER_LOGOUT_EPOCH_KEY,
        newValue: 'remote-epoch-1',
      })
    )

    expect(listener).toHaveBeenCalledTimes(1)
    unsubscribe()
  })

  it('invalidates subscribers on visibility/focus when epoch changed in background', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeMasterSessionInvalidation(listener)

    localStorage.setItem(TENANT_MASTER_LOGOUT_EPOCH_KEY, 'remote-epoch-2')
    window.dispatchEvent(new Event('focus'))

    expect(listener).toHaveBeenCalledTimes(1)
    unsubscribe()
  })

  it('ignores its own BroadcastChannel echo after local logout', async () => {
    const listener = vi.fn()
    const unsubscribe = subscribeMasterSessionInvalidation(listener)

    invalidateMasterSessions()
    expect(listener).toHaveBeenCalledTimes(1)

    // Wait for any same-tab BroadcastChannel message delivery
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(listener).toHaveBeenCalledTimes(1)

    // A logout from a genuinely different epoch still invalidates
    const remoteChannel = new BroadcastChannel(TENANT_MASTER_CHANNEL_NAME)
    remoteChannel.postMessage({ type: 'logout', epoch: 'other-tab-epoch' })
    await new Promise(resolve => setTimeout(resolve, 20))
    remoteChannel.close()

    expect(listener).toHaveBeenCalledTimes(2)
    unsubscribe()
  })
})
