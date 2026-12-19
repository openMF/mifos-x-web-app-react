/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  ErrorResponse,
  ErrorTimeout,
  User,
  UserManager,
  WebStorageStateStore,
} from 'oidc-client-ts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const makeUser = (
  accessToken: string,
  sub?: string,
  iss = 'https://idp.example.org'
): User =>
  ({
    access_token: accessToken,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    expired: false,
    profile: sub ? { iss, sub } : {},
  }) as User

function createFakeManager(initialUser: User | null = null) {
  let onAccessTokenExpiring: (() => void) | null = null
  let onUserLoaded: ((user: User) => void) | null = null
  let onSilentRenewError: ((err: Error) => void) | null = null
  let storedUser = initialUser

  return {
    settings: {
      automaticSilentRenew: false,
      accessTokenExpiringNotificationTimeInSeconds: 60,
      silentRequestTimeoutInSeconds: 10,
    },
    events: {
      addAccessTokenExpiring: vi.fn((cb: () => void) => {
        onAccessTokenExpiring = cb
        return () => {
          onAccessTokenExpiring = null
        }
      }),
      addUserLoaded: vi.fn((cb: (user: User) => void) => {
        onUserLoaded = cb
        return () => {
          onUserLoaded = null
        }
      }),
      addSilentRenewError: vi.fn((cb: (err: Error) => void) => {
        onSilentRenewError = cb
        return () => {
          onSilentRenewError = null
        }
      }),
    },
    getUser: vi.fn(async () => storedUser),
    setUser: (user: User | null) => {
      storedUser = user
    },
    signinSilent: vi.fn(async () => storedUser),
    removeUser: vi.fn(async () => {
      storedUser = null
    }),
    emitAccessTokenExpiring: () => onAccessTokenExpiring?.(),
    emitUserLoaded: (user: User) => onUserLoaded?.(user),
    emitSilentRenewError: (err: Error) => onSilentRenewError?.(err),
  }
}

function stubStorage(stored: Record<string, string>) {
  vi.resetModules()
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
}

beforeEach(() => {
  const queues = new Map<string, Promise<void>>()
  vi.stubGlobal('navigator', {
    onLine: true,
    locks: {
      async request<T>(
        name: string,
        options: { signal: AbortSignal },
        callback: () => Promise<T>
      ): Promise<T> {
        const previous = queues.get(name) ?? Promise.resolve()
        let release!: () => void
        const current = new Promise<void>(resolve => (release = resolve))
        const tail = previous.then(() => current)
        queues.set(name, tail)
        await previous
        try {
          if (options.signal.aborted)
            throw new DOMException('Aborted', 'AbortError')
          return await callback()
        } finally {
          release()
          if (queues.get(name) === tail) queues.delete(name)
        }
      },
    },
  })
})

afterEach(() => {
  vi.doUnmock('@/lib/oidc-config')
  vi.unstubAllGlobals()
})

describe('oidc-session ownership binding', () => {
  it('renews the active session on accessTokenExpiring and ignores unattributed userLoaded events', async () => {
    const stored: Record<string, string> = {}
    stubStorage(stored)
    const alice = makeUser('alice-1', 'alice-sub')
    const manager = createFakeManager(alice)
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    const http = await import('../http-client')
    const oidc = await import('../oidc-session')

    const alicePrincipal = oidc.getOidcPrincipal(alice)
    const s1 = http.commitOidcSession({
      accessToken: alice.access_token,
      expiresAt: alice.expires_at,
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: alicePrincipal,
    })
    oidc.markOidcSessionEstablished(s1.id, alicePrincipal)

    // Authorized automatic renewal for the active session updates the token.
    manager.signinSilent.mockResolvedValueOnce(makeUser('alice-2', 'alice-sub'))
    manager.emitAccessTokenExpiring()
    await vi.waitFor(() => expect(http.getOidcToken()).toBe('alice-2'))

    // Unattributed userLoaded events carry no session id and are ignored even
    // for the same principal while the session is established.
    manager.emitUserLoaded(makeUser('alice-unattributed', 'alice-sub'))
    expect(http.getOidcToken()).toBe('alice-2')

    // Missing subject and different principal also fail closed.
    manager.signinSilent.mockResolvedValueOnce(makeUser('no-sub-token'))
    manager.emitAccessTokenExpiring()
    await vi.waitFor(() =>
      expect(manager.signinSilent).toHaveBeenCalledTimes(2)
    )
    expect(http.getOidcToken()).toBe('alice-2')

    manager.signinSilent.mockResolvedValueOnce(makeUser('bob-1', 'bob-sub'))
    manager.emitAccessTokenExpiring()
    await vi.waitFor(() =>
      expect(manager.signinSilent).toHaveBeenCalledTimes(3)
    )
    expect(http.getOidcToken()).toBe('alice-2')
  })

  it('rejects a late automatic renewal started under a prior sign-in even after a same-principal replacement is established', async () => {
    const stored: Record<string, string> = {}
    stubStorage(stored)
    const alice = makeUser('alice-s1', 'alice-sub')
    const manager = createFakeManager(alice)
    let resolveS1Renewal!: (user: User) => void
    manager.signinSilent.mockImplementationOnce(
      () => new Promise(resolve => (resolveS1Renewal = resolve))
    )
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    const http = await import('../http-client')
    const oidc = await import('../oidc-session')

    const alicePrincipal = oidc.getOidcPrincipal(alice)
    const s1 = http.commitOidcSession({
      accessToken: 'alice-s1',
      expiresAt: alice.expires_at,
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: alicePrincipal,
    })
    oidc.markOidcSessionEstablished(s1.id, alicePrincipal)

    // Automatic renewal begins under session 1.
    manager.emitAccessTokenExpiring()
    await vi.waitFor(() =>
      expect(manager.signinSilent).toHaveBeenCalledTimes(1)
    )

    // User signs out and signs back in as the SAME principal, and session 2 is
    // fully established before session 1's renewal resolves.
    const s2 = http.commitOidcSession({
      accessToken: 'alice-s2',
      expiresAt: alice.expires_at,
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: alicePrincipal,
    })
    expect(s2.id).not.toBe(s1.id)
    oidc.markOidcSessionEstablished(s2.id, alicePrincipal)
    expect(oidc.isOidcSessionEstablished()).toBe(true)

    // Session 1's renewal resolves late (and an unattributed userLoaded fires).
    manager.emitUserLoaded(makeUser('alice-stale-event', 'alice-sub'))
    resolveS1Renewal(makeUser('alice-stale-s1', 'alice-sub'))
    await Promise.resolve()
    await Promise.resolve()

    expect(http.getOidcToken()).toBe('alice-s2')
    expect(http.getStoredAuthSessionId()).toBe(s2.id)

    // An automatic renewal initiated by session 2 itself still succeeds.
    manager.setUser(makeUser('alice-s2', 'alice-sub'))
    manager.signinSilent.mockResolvedValueOnce(
      makeUser('alice-s2-renewed', 'alice-sub')
    )
    manager.emitAccessTokenExpiring()
    await vi.waitFor(() => expect(http.getOidcToken()).toBe('alice-s2-renewed'))
  })

  it('seeds session and principal on reload, arms the expiring timer, and rejects other principals', async () => {
    const stored: Record<string, string> = {
      mifosOidcAccessToken: 'bob-initial',
      mifosAuthSessionV2: JSON.stringify({
        id: 'reloaded-oidc',
        mode: 'oidc',
        credential: 'bob-initial',
        server: 'https://app.example.org',
        tenant: 'default',
        principal: JSON.stringify(['https://idp.example.org', 'bob-sub']),
      }),
    }
    stubStorage(stored)
    const manager = createFakeManager(makeUser('bob-initial', 'bob-sub'))
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    const http = await import('../http-client')
    const oidc = await import('../oidc-session')

    expect(oidc.isOidcSessionEstablished()).toBe(true)
    expect(manager.getUser).toHaveBeenCalledTimes(1)

    manager.emitUserLoaded(makeUser('alice-wrong', 'alice-sub'))
    expect(http.getOidcToken()).toBe('bob-initial')

    manager.signinSilent.mockResolvedValueOnce(
      makeUser('bob-renewed', 'bob-sub')
    )
    manager.emitAccessTokenExpiring()
    await vi.waitFor(() => expect(http.getOidcToken()).toBe('bob-renewed'))
  })

  it('does not remove a newer session or different principal during endOidcSession', async () => {
    const stored: Record<string, string> = {}
    stubStorage(stored)
    const manager = createFakeManager(makeUser('bob-token', 'bob-sub'))
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    const http = await import('../http-client')
    const oidc = await import('../oidc-session')

    const s1 = http.commitOidcSession({
      accessToken: 'alice-token',
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: JSON.stringify(['https://idp.example.org', 'alice-sub']),
    })
    const s2 = http.commitOidcSession({
      accessToken: 'bob-token',
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: JSON.stringify(['https://idp.example.org', 'bob-sub']),
    })

    expect(await oidc.endOidcSession(s1.id)).toBe(false)
    expect(http.getStoredAuthSessionId()).toBe(s2.id)
    expect(manager.removeUser).not.toHaveBeenCalled()

    // Matching session id with a different stored provider user clears local
    // state without removing the other principal's provider record.
    manager.setUser(makeUser('alice-token', 'alice-sub'))
    expect(await oidc.endOidcSession(s2.id)).toBe(true)
    expect(http.getStoredAuthSessionId()).toBeNull()
    expect(manager.removeUser).not.toHaveBeenCalled()
  })

  it('returns unavailable instead of invalid when a fatal renewal error lands after session replacement', async () => {
    const stored: Record<string, string> = {}
    stubStorage(stored)
    const manager = createFakeManager(makeUser('alice-old', 'alice-sub'))
    let rejectSilent!: (err: unknown) => void
    manager.signinSilent.mockImplementation(
      () => new Promise((_, reject) => (rejectSilent = reject))
    )
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    const http = await import('../http-client')
    const oidc = await import('../oidc-session')

    const s1 = http.commitOidcSession({
      accessToken: 'alice-old',
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: JSON.stringify(['https://idp.example.org', 'alice-sub']),
    })
    const pending = oidc.renewOidcSession('alice-old', s1.id)
    await vi.waitFor(() =>
      expect(manager.signinSilent).toHaveBeenCalledTimes(1)
    )

    http.commitOidcSession({
      accessToken: 'bob-new',
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: JSON.stringify(['https://idp.example.org', 'bob-sub']),
    })

    rejectSilent(
      new ErrorResponse({
        error: 'invalid_grant',
        error_description: 'revoked',
      })
    )

    expect(await pending).toEqual({ status: 'unavailable' })
    expect(http.getOidcToken()).toBe('bob-new')
  })

  it('protects both app token store and real oidc-client-ts userStore when a stale renewal resolves after replacement', async () => {
    const stored: Record<string, string> = {}
    const storage = {
      getItem: (key: string) => stored[key] ?? null,
      setItem: (key: string, value: string) => {
        stored[key] = value
      },
      removeItem: (key: string) => {
        delete stored[key]
      },
      key: (index: number) => Object.keys(stored)[index] ?? null,
      get length() {
        return Object.keys(stored).length
      },
      clear: () => {
        for (const k of Object.keys(stored)) delete stored[k]
      },
    }
    vi.resetModules()
    vi.stubGlobal('window', {
      __env: { FINERACT_API_URL: '' },
      location: { origin: 'https://app.example.org', pathname: '/home' },
      localStorage: storage,
    })
    vi.stubGlobal('localStorage', storage)

    const now = Math.floor(Date.now() / 1000)
    const manager = new UserManager({
      authority: 'https://idp.example.org',
      client_id: 'mifos-web',
      redirect_uri: 'https://app.example.org/callback',
      metadata: {
        issuer: 'https://idp.example.org',
        authorization_endpoint: 'https://idp.example.org/auth',
        token_endpoint: 'https://idp.example.org/token',
      },
      userStore: new WebStorageStateStore({ store: storage }),
      stateStore: new WebStorageStateStore({ store: storage }),
      automaticSilentRenew: false,
    })

    const fetchRequests: { body: string; resolve: (res: Response) => void }[] =
      []
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>(resolve => {
            fetchRequests.push({
              body: String(init?.body ?? ''),
              resolve,
            })
          })
      )
    )

    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    const http = await import('../http-client')
    const oidc = await import('../oidc-session')

    const s1User = new User({
      access_token: 'alice-s1',
      refresh_token: 'rt-s1',
      token_type: 'Bearer',
      expires_at: now + 3600,
      profile: {
        iss: 'https://idp.example.org',
        sub: 'alice-sub',
        aud: 'mifos-web',
        exp: now + 3600,
        iat: now,
      },
    })
    const alicePrincipal = oidc.getOidcPrincipal(s1User)
    await manager.storeUser(s1User)
    const s1 = http.commitOidcSession({
      accessToken: 'alice-s1',
      expiresAt: now + 3600,
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: alicePrincipal,
      providerUser: s1User.toStorageString(),
    })
    oidc.markOidcSessionEstablished(s1.id, alicePrincipal)

    // Start session 1 renewal inside the real oidc-client-ts UserManager.
    const s1Renewal = oidc.renewOidcSession('alice-s1', s1.id)
    await vi.waitFor(() => expect(fetchRequests).toHaveLength(1))
    expect(fetchRequests[0].body).toContain('refresh_token=rt-s1')

    // Replace session 1 with session 2 (SAME principal) in both stores before
    // session 1's token response arrives.
    const s2User = new User({
      access_token: 'alice-s2',
      refresh_token: 'rt-s2',
      token_type: 'Bearer',
      expires_at: now + 7200,
      profile: {
        iss: 'https://idp.example.org',
        sub: 'alice-sub',
        aud: 'mifos-web',
        exp: now + 7200,
        iat: now,
      },
    })
    await manager.storeUser(s2User)
    const s2 = http.commitOidcSession({
      accessToken: 'alice-s2',
      expiresAt: now + 7200,
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: alicePrincipal,
      providerUser: s2User.toStorageString(),
    })
    oidc.markOidcSessionEstablished(s2.id, alicePrincipal)

    // Resolve session 1's token response; oidc-client-ts calls storeUser()
    // before returning from signinSilent(), which must NOT touch the shared
    // provider store.
    fetchRequests[0].resolve(
      new Response(
        JSON.stringify({
          access_token: 'alice-stale-s1',
          refresh_token: 'rt-stale-s1',
          token_type: 'Bearer',
          expires_in: 3600,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )

    expect(await s1Renewal).toEqual({ status: 'unavailable' })
    expect(http.getStoredAuthSessionId()).toBe(s2.id)
    expect(http.getOidcToken()).toBe('alice-s2')
    const afterStale = await manager.getUser()
    expect(afterStale?.access_token).toBe('alice-s2')
    expect(afterStale?.refresh_token).toBe('rt-s2')

    // Subsequent renewal for session 2 reads session 2's refresh token and
    // updates both stores on success.
    const s2Renewal = oidc.renewOidcSession('alice-s2', s2.id)
    await vi.waitFor(() => expect(fetchRequests).toHaveLength(2))
    expect(fetchRequests[1].body).toContain('refresh_token=rt-s2')

    fetchRequests[1].resolve(
      new Response(
        JSON.stringify({
          access_token: 'alice-s2-renewed',
          refresh_token: 'rt-s2-renewed',
          token_type: 'Bearer',
          expires_in: 3600,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )

    expect(await s2Renewal).toEqual({
      status: 'renewed',
      token: 'alice-s2-renewed',
    })
    expect(http.getOidcToken()).toBe('alice-s2-renewed')
    const afterS2Renew = await manager.getUser()
    expect(afterS2Renew?.access_token).toBe('alice-s2-renewed')
    expect(afterS2Renew?.refresh_token).toBe('rt-s2-renewed')

    manager.events.unload()
  })

  it('never spends or overwrites an overlapping same-principal Callback user before it commits', async () => {
    const stored: Record<string, string> = {}
    const storage = {
      getItem: (key: string) => stored[key] ?? null,
      setItem: (key: string, value: string) => {
        stored[key] = value
      },
      removeItem: (key: string) => {
        delete stored[key]
      },
      key: (index: number) => Object.keys(stored)[index] ?? null,
      get length() {
        return Object.keys(stored).length
      },
      clear: () => {
        for (const k of Object.keys(stored)) delete stored[k]
      },
    }
    vi.resetModules()
    vi.stubGlobal('window', {
      __env: { FINERACT_API_URL: '' },
      location: { origin: 'https://app.example.org', pathname: '/home' },
      localStorage: storage,
    })
    vi.stubGlobal('localStorage', storage)

    const now = Math.floor(Date.now() / 1000)
    const manager = new UserManager({
      authority: 'https://idp.example.org',
      client_id: 'mifos-web',
      redirect_uri: 'https://app.example.org/callback',
      metadata: {
        issuer: 'https://idp.example.org',
        authorization_endpoint: 'https://idp.example.org/auth',
        token_endpoint: 'https://idp.example.org/token',
      },
      userStore: new WebStorageStateStore({ store: storage }),
      stateStore: new WebStorageStateStore({ store: storage }),
      automaticSilentRenew: false,
    })

    const fetchRequests: { body: string; resolve: (res: Response) => void }[] =
      []
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>(resolve => {
            fetchRequests.push({
              body: String(init?.body ?? ''),
              resolve,
            })
          })
      )
    )
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    const http = await import('../http-client')
    const oidc = await import('../oidc-session')

    const s1User = new User({
      access_token: 'alice-s1',
      refresh_token: 'rt-s1',
      token_type: 'Bearer',
      expires_at: now + 3600,
      profile: {
        iss: 'https://idp.example.org',
        sub: 'alice-sub',
        aud: 'mifos-web',
        exp: now + 3600,
        iat: now,
      },
    })
    const alicePrincipal = oidc.getOidcPrincipal(s1User)
    await manager.storeUser(s1User)
    const s1 = http.commitOidcSession({
      accessToken: 'alice-s1',
      expiresAt: now + 3600,
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: alicePrincipal,
      providerUser: s1User.toStorageString(),
    })
    oidc.markOidcSessionEstablished(s1.id, alicePrincipal)

    // Overlapping sign-in for the same principal writes s2User to the shared
    // provider slot while Callback is still waiting on Fineract /userdetails.
    const s2User = new User({
      access_token: 'alice-s2',
      refresh_token: 'rt-s2',
      token_type: 'Bearer',
      expires_at: now + 7200,
      profile: {
        iss: 'https://idp.example.org',
        sub: 'alice-sub',
        aud: 'mifos-web',
        exp: now + 7200,
        iat: now,
      },
    })
    await manager.storeUser(s2User)

    // Renewal for s1 MUST use rt-s1 from s1's own record, never rt-s2.
    const s1Renewal = oidc.renewOidcSession('alice-s1', s1.id)
    await vi.waitFor(() => expect(fetchRequests).toHaveLength(1))
    expect(fetchRequests[0].body).toContain('refresh_token=rt-s1')
    expect(fetchRequests[0].body).not.toContain('rt-s2')

    // Even if s1 finishes before s2 commits, s1 must not overwrite s2User in
    // the shared provider slot.
    fetchRequests[0].resolve(
      new Response(
        JSON.stringify({
          access_token: 'alice-s1-rotated',
          refresh_token: 'rt-s1-rotated',
          token_type: 'Bearer',
          expires_in: 3600,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )
    expect(await s1Renewal).toEqual({
      status: 'renewed',
      token: 'alice-s1-rotated',
    })
    expect((await manager.getUser())?.refresh_token).toBe('rt-s2')
    expect(
      User.fromStorageString(http.getSessionOidcUser(s1.id)!).refresh_token
    ).toBe('rt-s1-rotated')

    // Now s2 commits with its untouched rt-s2.
    const s2 = http.commitOidcSession({
      accessToken: 'alice-s2',
      expiresAt: now + 7200,
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: alicePrincipal,
      providerUser: s2User.toStorageString(),
    })
    expect(
      User.fromStorageString(http.getSessionOidcUser(s2.id)!).refresh_token
    ).toBe('rt-s2')
    expect((await manager.getUser())?.refresh_token).toBe('rt-s2')

    manager.events.unload()
  })

  it('renews an already-expired OIDC session when seeded on reload and ends it if invalid', async () => {
    const expiredAt = Math.floor(Date.now() / 1000) - 60
    const stored: Record<string, string> = {
      mifosAuthSessionV2: JSON.stringify({
        id: 'expired-reloaded-oidc',
        mode: 'oidc',
        credential: 'expired-token',
        expiresAt: expiredAt,
        server: 'https://app.example.org',
        tenant: 'default',
        principal: JSON.stringify(['https://idp.example.org', 'alice-sub']),
      }),
    }
    stubStorage(stored)
    const manager = createFakeManager(makeUser('expired-token', 'alice-sub'))
    manager.signinSilent.mockRejectedValueOnce(
      new ErrorResponse({ error: 'invalid_grant' })
    )
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    const http = await import('../http-client')
    await import('../oidc-session')

    await vi.waitFor(() =>
      expect(manager.signinSilent).toHaveBeenCalledTimes(1)
    )
    await vi.waitFor(() => expect(http.getStoredAuthSession()).toBeNull())
    await vi.waitFor(() => expect(manager.removeUser).toHaveBeenCalledTimes(1))
  })

  it('bounds the caller wait while keeping the provider refresh exclusive', async () => {
    vi.useFakeTimers()
    try {
      const stored: Record<string, string> = {}
      stubStorage(stored)
      let resolveStalled!: (user: User) => void
      const manager = createFakeManager(makeUser('alice-1', 'alice-sub'))
      manager.signinSilent
        .mockImplementationOnce(
          () => new Promise(resolve => (resolveStalled = resolve))
        )
        .mockResolvedValueOnce(makeUser('alice-fresh', 'alice-sub'))
      vi.doMock('@/lib/oidc-config', () => ({
        getOidcUserManager: () => manager,
      }))

      const http = await import('../http-client')
      const oidc = await import('../oidc-session')
      const s1 = http.commitOidcSession({
        accessToken: 'alice-1',
        target: { server: 'https://app.example.org', tenant: 'default' },
        principal: JSON.stringify(['https://idp.example.org', 'alice-sub']),
      })

      const stalled = oidc.renewOidcSession('alice-1', s1.id)
      await vi.advanceTimersByTimeAsync(12_000)
      expect(await stalled).toEqual({ status: 'unavailable' })

      const waiting = oidc.renewOidcSession('alice-1', s1.id)
      await vi.advanceTimersByTimeAsync(1000)
      expect(manager.signinSilent).toHaveBeenCalledTimes(1)

      resolveStalled(makeUser('alice-late-renewal', 'alice-sub'))
      expect(await waiting).toEqual({
        status: 'renewed',
        token: 'alice-late-renewal',
      })
      expect(manager.signinSilent).toHaveBeenCalledTimes(1)
      expect(http.getOidcToken()).toBe('alice-late-renewal')
    } finally {
      vi.useRealTimers()
    }
  })

  it('skips removeUser when the shared provider user changes during endOidcSession', async () => {
    const stored: Record<string, string> = {}
    const storage = {
      getItem: (key: string) => stored[key] ?? null,
      setItem: (key: string, value: string) => {
        stored[key] = value
      },
      removeItem: (key: string) => {
        delete stored[key]
      },
      key: (index: number) => Object.keys(stored)[index] ?? null,
      get length() {
        return Object.keys(stored).length
      },
      clear: () => {
        for (const k of Object.keys(stored)) delete stored[k]
      },
    }
    vi.resetModules()
    vi.stubGlobal('window', {
      __env: { FINERACT_API_URL: '' },
      location: { origin: 'https://app.example.org', pathname: '/home' },
      localStorage: storage,
    })
    vi.stubGlobal('localStorage', storage)

    const now = Math.floor(Date.now() / 1000)
    const manager = new UserManager({
      authority: 'https://idp.example.org',
      client_id: 'mifos-web',
      redirect_uri: 'https://app.example.org/callback',
      userStore: new WebStorageStateStore({ store: storage }),
      stateStore: new WebStorageStateStore({ store: storage }),
      automaticSilentRenew: false,
    })
    const aliceUser = new User({
      access_token: 'alice-token',
      token_type: 'Bearer',
      expires_at: now + 3600,
      profile: {
        iss: 'https://idp.example.org',
        sub: 'alice-sub',
        aud: 'mifos-web',
        exp: now + 3600,
        iat: now,
      },
    })
    const bobUser = new User({
      access_token: 'bob-token',
      token_type: 'Bearer',
      expires_at: now + 3600,
      profile: {
        iss: 'https://idp.example.org',
        sub: 'bob-sub',
        aud: 'mifos-web',
        exp: now + 3600,
        iat: now,
      },
    })
    await manager.storeUser(aliceUser)
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    const http = await import('../http-client')
    const oidc = await import('../oidc-session')
    const s1 = http.commitOidcSession({
      accessToken: 'alice-token',
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: oidc.getOidcPrincipal(aliceUser),
      providerUser: aliceUser.toStorageString(),
    })

    const origGetUser = manager.getUser.bind(manager)
    vi.spyOn(manager, 'getUser').mockImplementationOnce(async () => {
      const result = await origGetUser()
      await manager.storeUser(bobUser)
      return result
    })

    expect(await oidc.endOidcSession(s1.id)).toBe(true)
    expect((await origGetUser())?.access_token).toBe('bob-token')
    manager.events.unload()
  })

  it('serializes concurrent renewals across two tabs via Web Locks so only one refresh token request is sent', async () => {
    const stored: Record<string, string> = {}
    const storage = {
      getItem: (key: string) => stored[key] ?? null,
      setItem: (key: string, value: string) => {
        stored[key] = value
      },
      removeItem: (key: string) => {
        delete stored[key]
      },
      key: (index: number) => Object.keys(stored)[index] ?? null,
      get length() {
        return Object.keys(stored).length
      },
      clear: () => {
        for (const k of Object.keys(stored)) delete stored[k]
      },
    }

    const queues = new Map<string, Promise<void>>()
    const lockRequest = vi.fn(
      async <T>(
        name: string,
        _options: { signal?: AbortSignal },
        callback: () => Promise<T>
      ): Promise<T> => {
        const previous = queues.get(name) ?? Promise.resolve()
        let release!: () => void
        const current = new Promise<void>(resolve => (release = resolve))
        queues.set(
          name,
          previous.then(() => current)
        )
        await previous
        try {
          return await callback()
        } finally {
          release()
        }
      }
    )

    vi.stubGlobal('window', {
      __env: { FINERACT_API_URL: '' },
      location: { origin: 'https://app.example.org', pathname: '/home' },
      localStorage: storage,
    })
    vi.stubGlobal('localStorage', storage)
    vi.stubGlobal('navigator', {
      onLine: true,
      locks: { request: lockRequest },
    })

    const now = Math.floor(Date.now() / 1000)
    const manager = new UserManager({
      authority: 'https://idp.example.org',
      client_id: 'mifos-web',
      redirect_uri: 'https://app.example.org/callback',
      metadata: {
        issuer: 'https://idp.example.org',
        authorization_endpoint: 'https://idp.example.org/auth',
        token_endpoint: 'https://idp.example.org/token',
      },
      userStore: new WebStorageStateStore({ store: storage }),
      stateStore: new WebStorageStateStore({ store: storage }),
      automaticSilentRenew: false,
    })

    const fetchRequests: { body: string; resolve: (res: Response) => void }[] =
      []
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>(resolve => {
            fetchRequests.push({
              body: String(init?.body ?? ''),
              resolve,
            })
          })
      )
    )
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    vi.resetModules()
    const httpTab1 = await import('../http-client')
    const oidcTab1 = await import('../oidc-session')

    vi.resetModules()
    const oidcTab2 = await import('../oidc-session')

    const s1User = new User({
      access_token: 'alice-s1',
      refresh_token: 'rt-s1',
      token_type: 'Bearer',
      expires_at: now + 3600,
      profile: {
        iss: 'https://idp.example.org',
        sub: 'alice-sub',
        aud: 'mifos-web',
        exp: now + 3600,
        iat: now,
      },
    })
    const principal = oidcTab1.getOidcPrincipal(s1User)
    await manager.storeUser(s1User)
    const s1 = httpTab1.commitOidcSession({
      accessToken: 'alice-s1',
      expiresAt: now + 3600,
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal,
      providerUser: s1User.toStorageString(),
    })
    oidcTab1.markOidcSessionEstablished(s1.id, principal)
    oidcTab2.markOidcSessionEstablished(s1.id, principal)

    const p1 = oidcTab1.renewOidcSession('alice-s1', s1.id)
    const p2 = oidcTab2.renewOidcSession('alice-s1', s1.id)

    await vi.waitFor(() => expect(fetchRequests).toHaveLength(1))
    expect(lockRequest).toHaveBeenCalledTimes(2)

    fetchRequests[0].resolve(
      new Response(
        JSON.stringify({
          access_token: 'alice-s2',
          refresh_token: 'rt-s2',
          token_type: 'Bearer',
          expires_in: 3600,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )

    expect(await Promise.all([p1, p2])).toEqual([
      { status: 'renewed', token: 'alice-s2' },
      { status: 'renewed', token: 'alice-s2' },
    ])
    expect(fetchRequests).toHaveLength(1)
    expect(httpTab1.getOidcToken()).toBe('alice-s2')
    manager.events.unload()
  })

  it('requires an interactive sign-in when Web Locks are unavailable', async () => {
    stubStorage({})
    vi.stubGlobal('navigator', { onLine: true })
    const manager = createFakeManager(makeUser('alice-initial', 'alice-sub'))
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))
    const http = await import('../http-client')
    const oidc = await import('../oidc-session')
    const session = http.commitOidcSession({
      accessToken: 'alice-initial',
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: JSON.stringify(['https://idp.example.org', 'alice-sub']),
    })

    expect(await oidc.renewOidcSession('alice-initial', session.id)).toEqual({
      status: 'invalid',
    })
    expect(manager.signinSilent).not.toHaveBeenCalled()
    expect(http.getOidcToken()).toBe('alice-initial')
  })

  it('re-arms the expiry timer instead of renewing early for tokens longer than setTimeout max', async () => {
    vi.useFakeTimers()
    try {
      const farExpiry = Math.floor(Date.now() / 1000) + 40 * 24 * 60 * 60
      const stored: Record<string, string> = {
        mifosAuthSessionV2: JSON.stringify({
          id: 'far-expiry-oidc',
          mode: 'oidc',
          credential: 'alice-long-lived',
          expiresAt: farExpiry,
          server: 'https://app.example.org',
          tenant: 'default',
          principal: JSON.stringify(['https://idp.example.org', 'alice-sub']),
        }),
      }
      stubStorage(stored)
      const manager = createFakeManager(
        makeUser('alice-long-lived', 'alice-sub')
      )
      vi.doMock('@/lib/oidc-config', () => ({
        getOidcUserManager: () => manager,
      }))

      await import('../oidc-session')

      await vi.advanceTimersByTimeAsync(2_147_483_647)
      expect(manager.signinSilent).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('returns invalid for sign-in recovery when persisting a rotated renewal fails, and keeps renewal when only mirroring throws', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const stored: Record<string, string> = {}
    let failCredentialWrite = false
    let failSharedMirrorWrite = false
    const storage = {
      getItem: (key: string) => stored[key] ?? null,
      setItem: (key: string, value: string) => {
        if (failCredentialWrite && key.startsWith('mifosSessionCredential:')) {
          throw new DOMException('Quota exceeded', 'QuotaExceededError')
        }
        if (failSharedMirrorWrite && key.startsWith('oidc.user:')) {
          throw new DOMException('Quota exceeded', 'QuotaExceededError')
        }
        stored[key] = value
      },
      removeItem: (key: string) => {
        delete stored[key]
      },
      key: (index: number) => Object.keys(stored)[index] ?? null,
      get length() {
        return Object.keys(stored).length
      },
      clear: () => {
        for (const k of Object.keys(stored)) delete stored[k]
      },
    }
    vi.resetModules()
    vi.stubGlobal('window', {
      __env: { FINERACT_API_URL: '' },
      location: { origin: 'https://app.example.org', pathname: '/home' },
      localStorage: storage,
    })
    vi.stubGlobal('localStorage', storage)

    const now = Math.floor(Date.now() / 1000)
    const manager = new UserManager({
      authority: 'https://idp.example.org',
      client_id: 'mifos-web',
      redirect_uri: 'https://app.example.org/callback',
      metadata: {
        issuer: 'https://idp.example.org',
        authorization_endpoint: 'https://idp.example.org/auth',
        token_endpoint: 'https://idp.example.org/token',
      },
      userStore: new WebStorageStateStore({ store: storage }),
      stateStore: new WebStorageStateStore({ store: storage }),
      automaticSilentRenew: false,
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              access_token: 'alice-rotated',
              refresh_token: 'rt-rotated',
              token_type: 'Bearer',
              expires_in: 3600,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
      )
    )
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    const http = await import('../http-client')
    const oidc = await import('../oidc-session')

    const s1User = new User({
      access_token: 'alice-s1',
      refresh_token: 'rt-s1',
      token_type: 'Bearer',
      expires_at: now + 3600,
      profile: {
        iss: 'https://idp.example.org',
        sub: 'alice-sub',
        aud: 'mifos-web',
        exp: now + 3600,
        iat: now,
      },
    })
    const principal = oidc.getOidcPrincipal(s1User)
    await manager.storeUser(s1User)
    const s1 = http.commitOidcSession({
      accessToken: 'alice-s1',
      expiresAt: now + 3600,
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal,
      providerUser: s1User.toStorageString(),
    })

    // 1. Atomic session write fails after provider returned a rotated token.
    failCredentialWrite = true
    expect(await oidc.renewOidcSession('alice-s1', s1.id)).toEqual({
      status: 'invalid',
    })
    expect(http.getOidcToken()).toBe('alice-s1')
    expect(
      User.fromStorageString(http.getSessionOidcUser(s1.id)!).refresh_token
    ).toBe('rt-s1')
    expect(errorSpy).toHaveBeenCalledWith(
      'Could not persist renewed OIDC session',
      expect.any(Error)
    )

    // 2. Atomic session write succeeds; shared provider mirror failure does not
    // fail the already-persisted renewal.
    failCredentialWrite = false
    failSharedMirrorWrite = true
    expect(await oidc.renewOidcSession('alice-s1', s1.id)).toEqual({
      status: 'renewed',
      token: 'alice-rotated',
    })
    expect(http.getOidcToken()).toBe('alice-rotated')
    expect(
      User.fromStorageString(http.getSessionOidcUser(s1.id)!).refresh_token
    ).toBe('rt-rotated')
    expect(errorSpy).toHaveBeenCalledWith(
      'Could not mirror renewed OIDC user',
      expect.any(Error)
    )

    manager.events.unload()
  })
})

describe('oidc-session edge cases (ported from PR #361)', () => {
  // Upstream tests that assume automaticSilentRenew: true or unattributed
  // userLoaded mirroring are superseded by the session-ownership tests above.

  it('logs silentRenewError without throwing', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    stubStorage({})
    const manager = createFakeManager(null)
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    await import('../oidc-session')
    manager.emitSilentRenewError(new Error('silent failure'))

    expect(errorSpy).toHaveBeenCalledWith(
      'OIDC silent renewal failed',
      expect.any(Error)
    )
  })

  it('handles a null UserManager safely during endOidcSession and renewOidcSession', async () => {
    stubStorage({})
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => null,
    }))

    const http = await import('../http-client')
    const oidc = await import('../oidc-session')
    const session = http.commitOidcSession({
      accessToken: 'token-1',
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: JSON.stringify(['https://idp.example.org', 'alice-sub']),
    })
    oidc.markOidcSessionEstablished(session.id, session.principal!)

    await expect(oidc.renewOidcSession('token-1', session.id)).resolves.toEqual(
      { status: 'unavailable' }
    )
    await expect(oidc.endOidcSession(session.id)).resolves.toBe(true)
    expect(oidc.isOidcSessionEstablished()).toBe(false)
    expect(http.getStoredAuthSession()).toBeNull()
  })

  it('logs and swallows errors thrown by removeUser', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    stubStorage({})
    const alice = makeUser('token-1', 'alice-sub')
    const manager = createFakeManager(alice)
    manager.removeUser.mockRejectedValueOnce(new Error('storage locked'))
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    const http = await import('../http-client')
    const oidc = await import('../oidc-session')
    const session = http.commitOidcSession({
      accessToken: 'token-1',
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: oidc.getOidcPrincipal(alice),
    })

    await expect(oidc.endOidcSession(session.id)).resolves.toBe(true)
    expect(oidc.isOidcSessionEstablished()).toBe(false)
    expect(http.getStoredAuthSession()).toBeNull()
    expect(errorSpy).toHaveBeenCalledWith(
      'Could not clear the stored OIDC user',
      expect.any(Error)
    )
  })

  it('returns unavailable when signinSilent resolves without an access token', async () => {
    stubStorage({})
    const alice = makeUser('stale', 'alice-sub')
    const manager = createFakeManager(alice)
    manager.signinSilent.mockResolvedValueOnce(null)
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    const http = await import('../http-client')
    const oidc = await import('../oidc-session')
    const session = http.commitOidcSession({
      accessToken: 'stale',
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: oidc.getOidcPrincipal(alice),
    })

    await expect(oidc.renewOidcSession('stale', session.id)).resolves.toEqual({
      status: 'unavailable',
    })
  })

  it('shares a single in-flight renewal across concurrent callers and clears afterwards', async () => {
    stubStorage({})
    const alice = makeUser('stale', 'alice-sub')
    const manager = createFakeManager(alice)
    let resolveSilent!: (user: User) => void
    manager.signinSilent.mockImplementationOnce(
      () => new Promise(resolve => (resolveSilent = resolve))
    )
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    const http = await import('../http-client')
    const oidc = await import('../oidc-session')
    const session = http.commitOidcSession({
      accessToken: 'stale',
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: oidc.getOidcPrincipal(alice),
    })

    const first = oidc.renewOidcSession('stale', session.id)
    const second = oidc.renewOidcSession('stale', session.id)

    await vi.waitFor(() =>
      expect(manager.signinSilent).toHaveBeenCalledTimes(1)
    )

    resolveSilent(makeUser('shared-token', 'alice-sub'))

    await expect(Promise.all([first, second])).resolves.toEqual([
      { status: 'renewed', token: 'shared-token' },
      { status: 'renewed', token: 'shared-token' },
    ])

    manager.setUser(makeUser('shared-token', 'alice-sub'))
    manager.signinSilent.mockResolvedValueOnce(
      makeUser('next-token', 'alice-sub')
    )
    await expect(
      oidc.renewOidcSession('shared-token', session.id)
    ).resolves.toEqual({
      status: 'renewed',
      token: 'next-token',
    })
    expect(manager.signinSilent).toHaveBeenCalledTimes(2)
  })

  it('returns unavailable on non-fatal OAuth ErrorResponse', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    stubStorage({})
    const alice = makeUser('stale', 'alice-sub')
    const manager = createFakeManager(alice)
    manager.signinSilent.mockRejectedValueOnce(
      new ErrorResponse({ error: 'temporarily_unavailable' })
    )
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    const http = await import('../http-client')
    const oidc = await import('../oidc-session')
    const session = http.commitOidcSession({
      accessToken: 'stale',
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: oidc.getOidcPrincipal(alice),
    })

    await expect(oidc.renewOidcSession('stale', session.id)).resolves.toEqual({
      status: 'unavailable',
    })
    expect(errorSpy).toHaveBeenCalled()
  })

  it('returns invalid when iframe silent renewal times out while online', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    stubStorage({})
    const alice = makeUser('stale', 'alice-sub')
    const manager = createFakeManager(alice)
    manager.signinSilent.mockRejectedValueOnce(
      new ErrorTimeout('frame timeout')
    )
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    const http = await import('../http-client')
    const oidc = await import('../oidc-session')
    const session = http.commitOidcSession({
      accessToken: 'stale',
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: oidc.getOidcPrincipal(alice),
    })

    await expect(oidc.renewOidcSession('stale', session.id)).resolves.toEqual({
      status: 'invalid',
    })
    expect(errorSpy).toHaveBeenCalled()
  })

  it('returns unavailable when iframe silent renewal times out while offline', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    stubStorage({})
    const origLocks = navigator.locks
    vi.stubGlobal('navigator', { onLine: false, locks: origLocks })
    const alice = makeUser('stale', 'alice-sub')
    const manager = createFakeManager(alice)
    manager.signinSilent.mockRejectedValueOnce(
      new ErrorTimeout('frame timeout')
    )
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    const http = await import('../http-client')
    const oidc = await import('../oidc-session')
    const session = http.commitOidcSession({
      accessToken: 'stale',
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: oidc.getOidcPrincipal(alice),
    })

    await expect(oidc.renewOidcSession('stale', session.id)).resolves.toEqual({
      status: 'unavailable',
    })
  })

  it('returns unavailable when refresh-token renewal times out even while online', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    stubStorage({})
    const alice = {
      ...makeUser('stale', 'alice-sub'),
      refresh_token: 'rt-1',
    } as User
    const manager = createFakeManager(alice)
    manager.signinSilent.mockRejectedValueOnce(
      new ErrorTimeout('network timeout')
    )
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    const http = await import('../http-client')
    const oidc = await import('../oidc-session')
    const session = http.commitOidcSession({
      accessToken: 'stale',
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: oidc.getOidcPrincipal(alice),
    })

    await expect(oidc.renewOidcSession('stale', session.id)).resolves.toEqual({
      status: 'unavailable',
    })
  })

  it('returns renewed if another path updated the session token while signinSilent failed', async () => {
    stubStorage({})
    const alice = makeUser('stale', 'alice-sub')
    const manager = createFakeManager(alice)
    vi.doMock('@/lib/oidc-config', () => ({
      getOidcUserManager: () => manager,
    }))

    const http = await import('../http-client')
    const oidc = await import('../oidc-session')
    const session = http.commitOidcSession({
      accessToken: 'stale',
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: oidc.getOidcPrincipal(alice),
    })

    manager.signinSilent.mockImplementationOnce(async () => {
      http.setOidcToken(
        'adopted-after-error',
        Math.floor(Date.now() / 1000) + 600,
        session.id
      )
      throw new Error('race error')
    })

    await expect(oidc.renewOidcSession('stale', session.id)).resolves.toEqual({
      status: 'renewed',
      token: 'adopted-after-error',
    })
  })
})
