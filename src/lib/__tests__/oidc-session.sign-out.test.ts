/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { ErrorResponse } from 'oidc-client-ts'
import { afterEach, describe, expect, it, vi } from 'vitest'

const TOKEN_KEY = 'mifosOidcAccessToken'
const SDK_KEY = 'oidc.user:https://idp.example.org:web'

/** A provider answer the test releases when it chooses. */
function deferred<T>() {
  let resolve: (value: T) => void = () => undefined
  let reject: (error: unknown) => void = () => undefined
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

/** Collects listeners the way UserManager events do. */
function emitter<T extends unknown[]>() {
  const listeners: Array<(...args: T) => void> = []
  const add = (listener: (...args: T) => void) => {
    listeners.push(listener)
    return () => {
      listeners.splice(listeners.indexOf(listener), 1)
    }
  }
  const raise = (...args: T) => [...listeners].forEach(fn => fn(...args))
  return { listeners, add, raise }
}

/**
 * Loads oidc-session with an OIDC session stored under `stale` and a manager
 * whose silent renewal waits for the test. `sdk.user` stands in for the
 * library's own user in the same storage.
 */
async function load(stale = 'stale-token') {
  vi.resetModules()
  const stored: Record<string, string> = { [TOKEN_KEY]: stale }
  vi.stubGlobal('window', {
    __env: { FINERACT_API_URL: '' },
    location: { origin: 'https://app.example.org', pathname: '/home' },
  })
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored[key] ?? null,
    setItem: (key: string, value: string) => {
      stored[key] = value
    },
    removeItem: (key: string) => {
      delete stored[key]
    },
  })

  const silent = deferred<{ access_token: string; expires_at: number }>()
  const sdk = {
    get user(): Record<string, unknown> | null {
      return stored[SDK_KEY] ? JSON.parse(stored[SDK_KEY]) : null
    },
    set user(user: Record<string, unknown> | null) {
      if (user) stored[SDK_KEY] = JSON.stringify(user)
      else delete stored[SDK_KEY]
    },
  }
  sdk.user = { access_token: stale, refresh_token: 'refresh', expired: false }
  const loaded = emitter<[{ access_token: string; expires_at: number }]>()
  const expiring = emitter<[]>()
  const manager = {
    settings: {
      authority: 'https://idp.example.org',
      client_id: 'web',
      automaticSilentRenew: false,
      accessTokenExpiringNotificationTimeInSeconds: 60,
      silentRequestTimeoutInSeconds: 10,
    },
    events: {
      addUserLoaded: loaded.add,
      addSilentRenewError: () => () => undefined,
      addAccessTokenExpiring: expiring.add,
      unload: vi.fn(async () => undefined),
    },
    stopSilentRenew: vi.fn(),
    startSilentRenew: vi.fn(),
    getUser: vi.fn(async () => sdk.user),
    signinSilent: vi.fn(() => silent.promise),
    removeUser: vi.fn(async () => {
      sdk.user = null
    }),
  }
  vi.doMock('@/lib/oidc-config', () => ({
    getOidcUserManager: () => manager,
  }))

  const session = await import('@/lib/oidc-session')
  return { session, stored, silent, manager, sdk, loaded, expiring }
}

const renewed = { access_token: 'renewed-token', expires_at: 4102444800 }

describe('renewOidcSession after a sign-out', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.doUnmock('@/lib/oidc-config')
  })

  it('drops a renewal that finishes after the session ended', async () => {
    const { session, stored, silent, manager } = await load()

    const outcome = session.renewOidcSession('stale-token')
    await vi.waitFor(() => expect(manager.signinSilent).toHaveBeenCalled())
    await session.endOidcSession()
    silent.resolve(renewed)

    expect(await outcome).toEqual({ status: 'unavailable' })
    expect(stored[TOKEN_KEY]).toBeUndefined()
  })

  it('does not take a token stored elsewhere when the renewal fails after the session ended', async () => {
    const { session, stored, silent, manager } = await load()

    const outcome = session.renewOidcSession('stale-token')
    await vi.waitFor(() => expect(manager.signinSilent).toHaveBeenCalled())
    await session.endOidcSession()
    manager.getUser.mockResolvedValue({
      access_token: 'renewed-token',
      refresh_token: 'refresh',
      expired: false,
    })
    silent.reject(new Error('network down'))

    expect(await outcome).toEqual({ status: 'unavailable' })
    expect(stored[TOKEN_KEY]).toBeUndefined()
  })

  it('keeps the token of a renewal that started after the sign-out', async () => {
    const { session, stored, silent, manager } = await load()

    await session.endOidcSession()
    const outcome = session.renewOidcSession('stale-token')
    await vi.waitFor(() => expect(manager.signinSilent).toHaveBeenCalled())
    silent.resolve(renewed)

    expect(await outcome).toEqual({
      status: 'renewed',
      token: 'renewed-token',
    })
    expect(stored[TOKEN_KEY]).toBe('renewed-token')
  })

  it('removes the stored user of a renewal that finishes after the session ended', async () => {
    const { session, silent, manager, sdk } = await load()

    const outcome = session.renewOidcSession('stale-token')
    await vi.waitFor(() => expect(manager.signinSilent).toHaveBeenCalled())
    await session.endOidcSession()
    // oidc-client-ts stores the renewed user before signinSilent() resolves.
    sdk.user = { ...renewed, refresh_token: 'refresh-2', expired: false }
    silent.resolve(renewed)

    expect(await outcome).toEqual({ status: 'unavailable' })
    expect(sdk.user).toBeNull()
  })

  it('does not take a token the automatic renewal brings after the session ended', async () => {
    const { session, stored, silent, manager, sdk, loaded } = await load()
    manager.settings.automaticSilentRenew = true
    sdk.user = { ...sdk.user, expires_in: 30 }

    const outcome = session.renewOidcSession('stale-token')
    await vi.waitFor(() => expect(manager.signinSilent).toHaveBeenCalled())
    silent.reject(new ErrorResponse({ error: 'invalid_grant' }))
    await vi.waitFor(() => expect(loaded.listeners).toHaveLength(2))
    await session.endOidcSession()
    loaded.raise(renewed)

    expect(await outcome).toEqual({ status: 'unavailable' })
    expect(stored[TOKEN_KEY]).toBeUndefined()
  })

  it('removes the stored user of an automatic renewal that outlived the session', async () => {
    const { session, sdk, loaded, expiring } = await load()

    expiring.raise()
    await session.endOidcSession()
    sdk.user = { ...renewed, refresh_token: 'refresh-2', expired: false }
    loaded.raise(renewed)

    await vi.waitFor(() => expect(sdk.user).toBeNull())
  })

  // The storage event of the other tab has not been handled here yet.
  const signOutInAnotherTab = (stored: Record<string, string>) => {
    delete stored[TOKEN_KEY]
    delete stored[SDK_KEY]
    stored.mifosOidcSignOuts = '1'
  }

  it('drops a renewal when another tab signed out meanwhile', async () => {
    const { session, stored, silent, manager, sdk, loaded } = await load()
    session.markOidcSessionEstablished()

    const outcome = session.renewOidcSession('stale-token')
    await vi.waitFor(() => expect(manager.signinSilent).toHaveBeenCalled())
    signOutInAnotherTab(stored)
    sdk.user = { ...renewed, refresh_token: 'refresh-2', expired: false }
    loaded.raise(renewed)
    silent.resolve(renewed)

    expect(await outcome).toEqual({ status: 'unavailable' })
    expect(stored[TOKEN_KEY]).toBeUndefined()
    expect(sdk.user).toBeNull()
  })

  it('drops an automatic renewal when another tab signed out meanwhile', async () => {
    const { session, stored, sdk, loaded, expiring } = await load()
    session.markOidcSessionEstablished()

    expiring.raise()
    signOutInAnotherTab(stored)
    sdk.user = { ...renewed, refresh_token: 'refresh-2', expired: false }
    loaded.raise(renewed)

    expect(stored[TOKEN_KEY]).toBeUndefined()
    expect(sdk.user).toBeNull()
  })

  it('keeps a login stored since the session ended', async () => {
    const { session, sdk, loaded, expiring } = await load()

    expiring.raise()
    await session.endOidcSession()
    const newer = { access_token: 'newer-token', expired: false }
    sdk.user = newer
    loaded.raise(renewed)

    expect(sdk.user).toEqual(newer)
  })
})
