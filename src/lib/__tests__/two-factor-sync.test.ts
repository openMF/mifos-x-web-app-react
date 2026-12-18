/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'

function makeStorage(initial: Record<string, string> = {}) {
  const data = { ...initial }
  return {
    data,
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => {
      data[k] = v
    },
    removeItem: (k: string) => {
      delete data[k]
    },
    clear: () => {
      for (const k of Object.keys(data)) delete data[k]
    },
  }
}

class FakeBroadcastChannel {
  static channels = new Map<string, Set<FakeBroadcastChannel>>()

  readonly name: string
  private listeners = new Set<(event: MessageEvent) => void>()
  closed = false

  constructor(name: string) {
    this.name = name
    let peers = FakeBroadcastChannel.channels.get(name)
    if (!peers) {
      peers = new Set()
      FakeBroadcastChannel.channels.set(name, peers)
    }
    peers.add(this)
  }

  addEventListener(_type: string, listener: (event: MessageEvent) => void) {
    this.listeners.add(listener)
  }

  postMessage(data: unknown) {
    const peers = FakeBroadcastChannel.channels.get(this.name)
    if (!peers) return
    for (const peer of peers) {
      if (peer === this || peer.closed) continue
      const event = { data } as MessageEvent
      for (const listener of peer.listeners) {
        listener(event)
      }
    }
  }

  close() {
    this.closed = true
    FakeBroadcastChannel.channels.get(this.name)?.delete(this)
  }
}

const SESSION_ID = 'basic-session-a'
const makeBasicSession = (
  credential: string,
  sessionId = SESSION_ID
): Record<string, string> => ({
  mifosAuthSessionV2: JSON.stringify({
    id: sessionId,
    mode: 'basic',
    credential,
    server: 'https://app.example.org',
    tenant: 'default',
  }),
  [`mifosSessionCredential:${sessionId}`]: JSON.stringify({ credential }),
})

async function setup(options?: {
  local?: Record<string, string>
  session?: Record<string, string>
  withoutBroadcastChannel?: boolean
}) {
  vi.resetModules()
  FakeBroadcastChannel.channels.clear()

  const local = makeStorage(options?.local)
  const session = makeStorage(options?.session)
  const windowListeners = new Map<string, Set<(event: StorageEvent) => void>>()

  vi.stubGlobal('localStorage', local)
  vi.stubGlobal('sessionStorage', session)
  vi.stubGlobal('window', {
    __env: {},
    location: { origin: 'https://app.example.org', pathname: '/home' },
    setTimeout,
    clearTimeout,
    dispatchEvent: () => true,
    addEventListener: (type: string, cb: (event: StorageEvent) => void) => {
      let set = windowListeners.get(type)
      if (!set) {
        set = new Set()
        windowListeners.set(type, set)
      }
      set.add(cb)
    },
  })

  if (options?.withoutBroadcastChannel) {
    vi.stubGlobal('BroadcastChannel', undefined)
  } else {
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel)
  }

  const clearPendingVerification = vi.fn()
  const getPendingVerification = vi.fn(() => ({ sessionId: SESSION_ID }))
  vi.doMock('@/lib/two-factor', () => ({
    clearPendingVerification,
    getPendingVerification,
  }))
  const clearPendingRenewal = vi.fn()
  const getPendingRenewal = vi.fn(() => null)
  vi.doMock('@/lib/password-renewal', () => ({
    clearPendingRenewal,
    getPendingRenewal,
  }))

  const sync = await import('../two-factor-sync')
  const httpClient = await import('../http-client')

  const emitStorage = (key: string | null, oldValue: string | null = null) => {
    const event = { key, oldValue } as StorageEvent
    for (const cb of windowListeners.get('storage') ?? []) {
      cb(event)
    }
  }

  return {
    sync,
    httpClient,
    local,
    session,
    clearPendingVerification,
    getPendingVerification,
    emitStorage,
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.doUnmock('@/lib/two-factor')
  vi.doUnmock('@/lib/password-renewal')
  FakeBroadcastChannel.channels.clear()
})

describe('startTwoFactorSync', () => {
  it('is a no-op when BroadcastChannel is unavailable', async () => {
    const { sync } = await setup({ withoutBroadcastChannel: true })
    expect(() => sync.startTwoFactorSync()).not.toThrow()
  })

  it('opens only one BroadcastChannel even if called repeatedly', async () => {
    const { sync } = await setup()
    sync.startTwoFactorSync()
    sync.startTwoFactorSync()

    expect(FakeBroadcastChannel.channels.get('mifos-two-factor')?.size).toBe(1)
  })

  it('provides the sessionStorage token when another tab requests it for the same session and credential', async () => {
    const validTo = Date.now() + 60_000
    const { sync } = await setup({
      local: makeBasicSession('cred-A'),
      session: {
        [`mifosTwoFactorToken:${SESSION_ID}`]: JSON.stringify({
          token: 'tfa-123',
          validTo,
          sessionId: SESSION_ID,
        }),
      },
    })

    sync.startTwoFactorSync()

    const peer = new FakeBroadcastChannel('mifos-two-factor')
    const received: unknown[] = []
    peer.addEventListener('message', e => received.push(e.data))

    peer.postMessage({
      type: 'REQUEST_TOKEN',
      sessionId: SESSION_ID,
      authorization: 'cred-A',
    })

    expect(received).toEqual([
      {
        type: 'PROVIDE_TOKEN',
        sessionId: SESSION_ID,
        authorization: 'cred-A',
        token: 'tfa-123',
        validTo,
      },
    ])
  })

  it('does not share the token when the requesting session or credential belongs to another sign-in', async () => {
    const validTo = Date.now() + 60_000
    const { sync } = await setup({
      local: makeBasicSession('cred-A'),
      session: {
        [`mifosTwoFactorToken:${SESSION_ID}`]: JSON.stringify({
          token: 'tfa-123',
          validTo,
          sessionId: SESSION_ID,
        }),
      },
    })

    sync.startTwoFactorSync()

    const peer = new FakeBroadcastChannel('mifos-two-factor')
    const received: unknown[] = []
    peer.addEventListener('message', e => received.push(e.data))

    peer.postMessage({
      type: 'REQUEST_TOKEN',
      sessionId: SESSION_ID,
      authorization: 'cred-B',
    })
    peer.postMessage({
      type: 'REQUEST_TOKEN',
      sessionId: 'other-session',
      authorization: 'cred-A',
    })

    expect(received).toEqual([])
  })

  it('does not share a token kept only in localStorage (remembered tokens sync via localStorage)', async () => {
    const validTo = Date.now() + 60_000
    const { sync } = await setup({
      local: {
        ...makeBasicSession('cred-A'),
        [`mifosTwoFactorToken:${SESSION_ID}`]: JSON.stringify({
          token: 'tfa-rem',
          validTo,
        }),
      },
      session: {},
    })

    sync.startTwoFactorSync()

    const peer = new FakeBroadcastChannel('mifos-two-factor')
    const received: unknown[] = []
    peer.addEventListener('message', e => received.push(e.data))

    peer.postMessage({
      type: 'REQUEST_TOKEN',
      sessionId: SESSION_ID,
      authorization: 'cred-A',
    })

    expect(received).toEqual([])
  })

  it('drops pending verification and session token when mifosAuthSessionV2 changes or storage is cleared', async () => {
    const validTo = Date.now() + 60_000
    const initialLocal = makeBasicSession('cred-A')
    const oldSessionRaw = initialLocal.mifosAuthSessionV2
    const tokenKey = `mifosTwoFactorToken:${SESSION_ID}`
    const { sync, local, session, clearPendingVerification, emitStorage } =
      await setup({
        local: initialLocal,
        session: {
          [tokenKey]: JSON.stringify({ token: 'tfa-123', validTo }),
        },
      })

    sync.startTwoFactorSync()

    // Unrelated storage key does nothing
    emitStorage('mifosTenant')
    expect(clearPendingVerification).not.toHaveBeenCalled()
    expect(session.data[tokenKey]).toBeDefined()

    // Active session change clears pending verification and session token
    delete local.data.mifosAuthSessionV2
    emitStorage('mifosAuthSessionV2', oldSessionRaw)
    expect(clearPendingVerification).toHaveBeenCalledTimes(1)
    expect(session.data[tokenKey]).toBeUndefined()

    // Null key (localStorage.clear()) also clears
    session.data[tokenKey] = 're-added'
    emitStorage(null, oldSessionRaw)
    expect(clearPendingVerification).toHaveBeenCalledTimes(2)
    expect(session.data[tokenKey]).toBeUndefined()
  })
})

describe('requestSharedTwoFactorToken', () => {
  it('resolves false immediately when BroadcastChannel is unavailable or user has no auth token', async () => {
    const noChannel = await setup({
      local: makeBasicSession('cred-A'),
      withoutBroadcastChannel: true,
    })
    await expect(noChannel.sync.requestSharedTwoFactorToken()).resolves.toBe(
      false
    )

    const noAuth = await setup({ local: {} })
    await expect(noAuth.sync.requestSharedTwoFactorToken()).resolves.toBe(false)
  })

  it('stores the received token in sessionStorage and resolves true when another tab answers', async () => {
    const validTo = Date.now() + 60_000
    const { sync, httpClient, session, local } = await setup({
      local: makeBasicSession('cred-A'),
      session: {},
    })

    const responder = new FakeBroadcastChannel('mifos-two-factor')
    responder.addEventListener('message', event => {
      if (event.data?.type === 'REQUEST_TOKEN') {
        responder.postMessage({
          type: 'PROVIDE_TOKEN',
          sessionId: event.data.sessionId,
          authorization: event.data.authorization,
          token: 'shared-tfa-token',
          validTo,
        })
      }
    })

    await expect(sync.requestSharedTwoFactorToken(200)).resolves.toBe(true)

    expect(httpClient.getStoredTwoFactorToken()).toEqual({
      token: 'shared-tfa-token',
      validTo,
      sessionId: SESSION_ID,
    })
    expect(session.data[`mifosTwoFactorToken:${SESSION_ID}`]).toBeDefined()
    expect(local.data[`mifosSessionTfaRequired:${SESSION_ID}`]).toBe('required')
  })

  it('ignores mismatched sessions, credentials, expired tokens, and malformed messages, then times out false', async () => {
    vi.useFakeTimers()
    const { sync, httpClient } = await setup({
      local: makeBasicSession('cred-A'),
      session: {},
    })

    const responder = new FakeBroadcastChannel('mifos-two-factor')
    responder.addEventListener('message', event => {
      if (event.data?.type === 'REQUEST_TOKEN') {
        // Wrong session
        responder.postMessage({
          type: 'PROVIDE_TOKEN',
          sessionId: 'other-session',
          authorization: 'cred-A',
          token: 'wrong-session-token',
          validTo: Date.now() + 60_000,
        })
        // Wrong user
        responder.postMessage({
          type: 'PROVIDE_TOKEN',
          sessionId: SESSION_ID,
          authorization: 'cred-B',
          token: 'wrong-user-token',
          validTo: Date.now() + 60_000,
        })
        // Expired
        responder.postMessage({
          type: 'PROVIDE_TOKEN',
          sessionId: SESSION_ID,
          authorization: 'cred-A',
          token: 'expired-token',
          validTo: Date.now() - 1000,
        })
        // Malformed token (valid validTo)
        responder.postMessage({
          type: 'PROVIDE_TOKEN',
          sessionId: SESSION_ID,
          authorization: 'cred-A',
          token: 123,
          validTo: Date.now() + 60_000,
        })
        // Malformed validTo (valid token; string timestamp would pass `> Date.now()` without typeof check)
        responder.postMessage({
          type: 'PROVIDE_TOKEN',
          sessionId: SESSION_ID,
          authorization: 'cred-A',
          token: 'valid-token',
          validTo: String(Date.now() + 60_000),
        })
      }
    })

    const pending = sync.requestSharedTwoFactorToken(100)
    await vi.advanceTimersByTimeAsync(100)

    await expect(pending).resolves.toBe(false)
    expect(httpClient.getStoredTwoFactorToken()).toBeNull()
  })

  it('ignores a response if the active session changed while waiting', async () => {
    vi.useFakeTimers()
    const { sync, local, httpClient } = await setup({
      local: makeBasicSession('cred-A'),
      session: {},
    })

    const responder = new FakeBroadcastChannel('mifos-two-factor')
    responder.addEventListener('message', event => {
      if (event.data?.type === 'REQUEST_TOKEN') {
        // Tab switched session before response arrived
        Object.assign(local.data, makeBasicSession('cred-B', 'basic-session-b'))
        responder.postMessage({
          type: 'PROVIDE_TOKEN',
          sessionId: SESSION_ID,
          authorization: 'cred-A',
          token: 'stale-user-token',
          validTo: Date.now() + 60_000,
        })
      }
    })

    const pending = sync.requestSharedTwoFactorToken(100)
    await vi.advanceTimersByTimeAsync(100)

    await expect(pending).resolves.toBe(false)
    expect(httpClient.getStoredTwoFactorToken()).toBeNull()
  })
})
