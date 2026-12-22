/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { User, UserManager, WebStorageStateStore } from 'oidc-client-ts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const AUTHORITY = 'https://idp.example.org'
const TOKEN_KEY = 'mifosOidcAccessToken'

/** Loads oidc-session on a real UserManager whose token endpoint waits. */
async function renewing() {
  vi.resetModules()
  let answer: (response: Response) => void = () => undefined
  const tokenRequest = vi.fn(
    () =>
      new Promise<Response>(resolve => {
        answer = resolve
      })
  )
  vi.stubGlobal('fetch', tokenRequest)

  const manager = new UserManager({
    authority: AUTHORITY,
    client_id: 'web',
    redirect_uri: 'https://app.example.org/callback',
    automaticSilentRenew: true,
    metadata: {
      issuer: AUTHORITY,
      token_endpoint: `${AUTHORITY}/token`,
      authorization_endpoint: `${AUTHORITY}/auth`,
    },
    userStore: new WebStorageStateStore({ store: window.localStorage }),
  })
  vi.doMock('@/lib/oidc-config', () => ({ getOidcUserManager: () => manager }))
  const session = await import('@/lib/oidc-session')

  await manager.storeUser(
    new User({
      access_token: 'first-token',
      refresh_token: 'first-refresh',
      token_type: 'Bearer',
      scope: 'openid',
      profile: { sub: 'mifos', iss: AUTHORITY, aud: 'web', exp: 0, iat: 0 },
      // Inside the 60 seconds before expiry in which the SDK renews.
      expires_at: Math.floor(Date.now() / 1000) + 30,
    })
  )
  session.markOidcSessionEstablished()
  // Reading the user starts the SDK's expiry timers.
  await manager.getUser()
  await vi.waitFor(() => expect(tokenRequest).toHaveBeenCalled(), 5000)

  const finishRenewal = () =>
    answer(
      new Response(
        JSON.stringify({
          access_token: 'renewed-token',
          refresh_token: 'renewed-refresh',
          token_type: 'Bearer',
          expires_in: 3600,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )
  return { session, manager, finishRenewal }
}

describe('automatic renewal by the real UserManager', () => {
  beforeEach(() => localStorage.clear())

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.doUnmock('@/lib/oidc-config')
    localStorage.clear()
  })

  it('does not bring the user back when it finishes after a sign-out', async () => {
    const { session, manager, finishRenewal } = await renewing()
    const loaded = vi.fn()
    manager.events.addUserLoaded(loaded)

    await session.endOidcSession()
    expect(await manager.getUser()).toBeNull()
    finishRenewal()

    await vi.waitFor(() => expect(loaded).toHaveBeenCalled())
    await vi.waitFor(async () => expect(await manager.getUser()).toBeNull())
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
    manager.stopSilentRenew()
  })

  it('keeps a login another tab stores while it is being removed', async () => {
    const { session, manager, finishRenewal } = await renewing()
    const key = `oidc.user:${AUTHORITY}:web`
    const newer = JSON.stringify({ access_token: 'newer-token' })
    await session.endOidcSession()
    // Runs right after the module's own listener has looked at the store.
    const loaded = vi.fn(() => localStorage.setItem(key, newer))
    manager.events.addUserLoaded(loaded)
    const unloaded = vi.fn()
    manager.events.addUserUnloaded(unloaded)

    finishRenewal()

    await vi.waitFor(() => expect(loaded).toHaveBeenCalled())
    await vi.waitFor(() => expect(unloaded).toHaveBeenCalled())
    expect(localStorage.getItem(key)).toBe(newer)
    manager.stopSilentRenew()
  })

  it('still stores the renewed token while the session is open', async () => {
    const { manager, finishRenewal } = await renewing()

    finishRenewal()

    await vi.waitFor(() =>
      expect(localStorage.getItem(TOKEN_KEY)).toBe('renewed-token')
    )
    expect((await manager.getUser())?.access_token).toBe('renewed-token')
    manager.stopSilentRenew()
  })
})
