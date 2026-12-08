/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'

const TOKEN_KEY = 'mifosOidcAccessToken'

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

/**
 * Loads oidc-session with an OIDC session stored under `stale` and a manager
 * whose silent renewal waits for the test.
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
  const manager = {
    settings: {
      automaticSilentRenew: false,
      accessTokenExpiringNotificationTimeInSeconds: 60,
      silentRequestTimeoutInSeconds: 10,
    },
    events: {
      addUserLoaded: () => () => undefined,
      addSilentRenewError: () => () => undefined,
    },
    getUser: vi.fn(async () => ({
      access_token: stale,
      refresh_token: 'refresh',
      expired: false,
    })),
    signinSilent: vi.fn(() => silent.promise),
    removeUser: vi.fn(async () => undefined),
  }
  vi.doMock('@/lib/oidc-config', () => ({
    getOidcUserManager: () => manager,
  }))

  const session = await import('@/lib/oidc-session')
  return { session, stored, silent, manager }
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
})
