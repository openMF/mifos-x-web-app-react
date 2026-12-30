/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { InternalAxiosRequestConfig } from 'axios'

const KEY = 'bWlmb3M6cGFzc3dvcmQ='
const DAY = 24 * 60 * 60 * 1000

/** Fineract's answer to a password sign-in without two-factor. */
const signInAnswer = {
  username: 'mifos',
  userId: 1,
  base64EncodedAuthenticationKey: KEY,
  authenticated: true,
  officeName: 'Head Office',
  roles: [{ id: 1, name: 'Super user' }],
  permissions: ['ALL_FUNCTIONS'],
  shouldRenewPassword: false,
  isTwoFactorAuthenticationRequired: false,
}

const SIGN_IN_KEYS = ['mifosToken', 'mifosUser', 'mifosUserDetails']

function makeStorage(data: Record<string, string>) {
  return {
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value
    },
    removeItem: (key: string) => {
      delete data[key]
    },
  }
}

const STORES = ['localStorage', 'sessionStorage'] as const

/** Puts a tab's storage in place, returning what was there. */
function swapStores(stores: Record<string, unknown>) {
  const previous: Record<string, unknown> = {}
  for (const name of STORES) {
    previous[name] = (globalThis as Record<string, unknown>)[name]
    Object.defineProperty(globalThis, name, {
      value: stores[name],
      configurable: true,
      writable: true,
    })
  }
  return previous
}

/**
 * Delivers to the other tabs, each with the storage of its own tab: the
 * modules read sessionStorage when a message arrives.
 */
class FakeBroadcastChannel {
  static channels = new Map<string, Set<FakeBroadcastChannel>>()

  readonly name: string
  private listeners = new Set<(event: MessageEvent) => void>()
  private stores: Record<string, unknown> = {}

  constructor(name: string) {
    this.name = name
    for (const store of STORES) {
      this.stores[store] = (globalThis as Record<string, unknown>)[store]
    }
    const peers = FakeBroadcastChannel.channels.get(name) ?? new Set()
    FakeBroadcastChannel.channels.set(name, peers)
    peers.add(this)
  }

  addEventListener(_type: string, listener: (event: MessageEvent) => void) {
    this.listeners.add(listener)
  }

  postMessage(data: unknown) {
    for (const peer of [
      ...(FakeBroadcastChannel.channels.get(this.name) ?? []),
    ]) {
      if (peer === this) continue
      const previous = swapStores(peer.stores)
      try {
        for (const listener of peer.listeners) {
          listener({ data } as MessageEvent)
        }
      } finally {
        swapStores(previous)
      }
    }
  }

  close() {
    FakeBroadcastChannel.channels.get(this.name)?.delete(this)
  }
}

/** One browser tab: its own sessionStorage, the browser's localStorage. */
function stubTab(
  local: Record<string, string>,
  session: Record<string, string>
) {
  vi.resetModules()
  vi.stubGlobal('window', {
    __env: { FINERACT_API_URL: '' },
    location: { origin: 'https://app.example.org', pathname: '/home' },
    dispatchEvent: () => true,
    addEventListener: vi.fn(),
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
  })
  vi.stubGlobal('localStorage', makeStorage(local))
  vi.stubGlobal('sessionStorage', makeStorage(session))
}

async function signIn(
  local: Record<string, string>,
  session: Record<string, string>,
  rememberMe?: boolean
) {
  stubTab(local, session)
  const { default: fineract } = await import('../axios')
  fineract.defaults.adapter = async (config: InternalAxiosRequestConfig) => ({
    data: signInAnswer,
    status: 200,
    statusText: '',
    headers: {},
    config,
  })
  const slice = await import('@/pages/login/loginSlice')
  const result = await slice.loginUser({
    username: 'mifos',
    password: 'password',
    rememberMe,
  })(vi.fn(), () => ({}), undefined)
  return { slice, result }
}

afterEach(() => {
  vi.unstubAllGlobals()
  FakeBroadcastChannel.channels.clear()
})

describe('Remember me', () => {
  it('keeps a sign-in without it for this browser session only', async () => {
    const local: Record<string, string> = {}
    const session: Record<string, string> = {}
    const { result } = await signIn(local, session)

    expect(result.payload).toMatchObject({ userId: 1, username: 'mifos' })
    for (const key of SIGN_IN_KEYS) {
      expect(session[key], key).toBeDefined()
      expect(local[key], key).toBeUndefined()
    }
  })

  it('keeps a sign-in with it after the browser closes', async () => {
    const local: Record<string, string> = {}
    const session: Record<string, string> = {}
    await signIn(local, session, true)

    for (const key of SIGN_IN_KEYS) {
      expect(local[key], key).toBeDefined()
      expect(session[key], key).toBeUndefined()
    }
  })

  it('replaces a remembered sign-in with one for this session', async () => {
    const local: Record<string, string> = {
      mifosToken: 'b2xkOnVzZXI=',
      mifosUser: JSON.stringify({ userId: 9, username: 'old' }),
      mifosUserDetails: JSON.stringify({ userId: 9, permissions: [] }),
    }
    const session: Record<string, string> = {}
    await signIn(local, session, false)

    const http = await import('../http-client')
    expect(http.getAuthToken()).toBe(KEY)
    expect(http.getSignedInUser()?.username).toBe('mifos')
    for (const key of SIGN_IN_KEYS) {
      expect(local[key], key).toBeUndefined()
    }
  })

  it('is signed out once the browser is closed without it', async () => {
    const local: Record<string, string> = {}
    await signIn(local, {})

    // A new browser session starts with an empty sessionStorage.
    stubTab(local, {})
    const http = await import('../http-client')
    expect(http.hasSession()).toBe(false)
  })

  it('keeps a changed password where the sign-in is', async () => {
    const local: Record<string, string> = {}
    const session: Record<string, string> = {}
    await signIn(local, session)

    const http = await import('../http-client')
    http.setBasicCredentials('mifos', 'new-password')

    expect(session.mifosToken).toBe(
      http.encodeBasicCredential('mifos', 'new-password')
    )
    expect(local.mifosToken).toBeUndefined()
  })

  it('signs out of either store', async () => {
    const local: Record<string, string> = {}
    const session: Record<string, string> = {}
    const { slice } = await signIn(local, session)

    slice.default(undefined, slice.logout())

    for (const key of SIGN_IN_KEYS) {
      expect(session[key], key).toBeUndefined()
      expect(local[key], key).toBeUndefined()
    }
  })

  it('applies to a sign-in finished with a one-time code', async () => {
    const local: Record<string, string> = {}
    const session: Record<string, string> = {}
    stubTab(local, session)
    const slice = await import('@/pages/login/loginSlice')
    const verification = {
      username: 'mifos',
      authKey: KEY,
      target: { server: 'https://app.example.org', tenant: 'default' },
      rememberMe: false,
      reason: 'signIn' as const,
      user: { ...signInAnswer, isTwoFactorAuthenticationRequired: true },
    }
    const twoFactor = await import('../two-factor')
    twoFactor.setPendingVerification(verification)

    await slice.completeTwoFactor({
      verification,
      accessToken: { token: 'code', validFrom: 1, validTo: Date.now() + DAY },
    })(vi.fn(), () => ({}), undefined)

    expect(session.mifosToken).toBe(KEY)
    expect(local.mifosToken).toBeUndefined()
  })
})

describe('a new tab', () => {
  /** An open tab answering on the channel, and a new tab asking. */
  async function openTabs(
    openLocal: Record<string, string>,
    openSession: Record<string, string>,
    newSession: Record<string, string> = {}
  ) {
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel)
    stubTab(openLocal, openSession)
    const open = await import('../session-share')
    open.startSessionShare()

    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel)
    stubTab(openLocal, newSession)
    const tab = await import('../session-share')
    const http = await import('../http-client')
    return { tab, http }
  }

  const sessionSignIn = {
    mifosSessionId: 'session-1',
    mifosToken: KEY,
    mifosUser: JSON.stringify({ userId: 1, username: 'mifos' }),
    mifosUserDetails: JSON.stringify({ userId: 1, permissions: ['ALL'] }),
  }

  it('gets the sign-in of an open tab of the same session', async () => {
    const newSession: Record<string, string> = {}
    const { tab, http } = await openTabs(
      { mifosSessionId: 'session-1' },
      { ...sessionSignIn },
      newSession
    )

    await expect(tab.requestSharedSession()).resolves.toBe(true)
    expect(newSession).toEqual(sessionSignIn)
    expect(http.getAuthToken()).toBe(KEY)
  })

  it('does not wait for a channel timeout on a first visit', async () => {
    const { tab, http } = await openTabs({}, {})

    const timer = vi.spyOn(window, 'setTimeout')
    await expect(tab.requestSharedSession(20)).resolves.toBe(false)
    expect(timer).not.toHaveBeenCalled()
    expect(http.hasSession()).toBe(false)
  })

  it('cannot restore a signed-out session from a peer that missed the storage event', async () => {
    const local = { mifosSessionId: 'session-1' }
    const peer = { ...sessionSignIn, mifosTwoFactorToken: 'old' }
    const { tab, http } = await openTabs(local, peer, { ...sessionSignIn })
    http.clearAuthToken()
    expect(local).toEqual({})
    await expect(tab.requestSharedSession()).resolves.toBe(false)
    // Even if another login starts, the old tab cannot answer for it.
    local.mifosSessionId = 'session-2'
    await expect(tab.requestSharedSession(20)).resolves.toBe(false)
    expect(peer).toEqual({})
  })

  it('clears a shared copy when a peer signs out', async () => {
    const local: Record<string, string> = { mifosSessionId: 'session-1' }
    const copy = { ...sessionSignIn }
    const { tab, http } = await openTabs(local, {}, copy)
    const ended = vi.fn()
    tab.startSessionShare(ended)
    const listener = vi
      .mocked(window.addEventListener)
      .mock.calls.find(([name]) => name === 'storage')?.[1] as EventListener
    delete local.mifosSessionId
    listener({ key: 'mifosSessionId' } as StorageEvent)
    expect(copy).toEqual({})
    expect(ended).toHaveBeenCalledOnce()
    expect(http.hasSession()).toBe(false)
  })

  it('notifies the app once if a credential read beats the storage event', async () => {
    const local = { mifosSessionId: 'session-1' }
    const { tab, http } = await openTabs(local, {}, { ...sessionSignIn })
    const ended = vi.fn()
    tab.startSessionShare(ended)
    local.mifosSessionId = 'session-2'
    expect(http.getSignedInUser()).toBeNull()
    expect(ended).toHaveBeenCalledOnce()
    expect(http.hasSession()).toBe(false)
    expect(ended).toHaveBeenCalledOnce()
  })

  it('rolls back partial storage when a shared sign-in does not fit', async () => {
    const copy = {}
    const { tab, http } = await openTabs(
      { mifosSessionId: 'session-1' },
      { ...sessionSignIn },
      copy
    )
    const write = sessionStorage.setItem
    vi.spyOn(sessionStorage, 'setItem').mockImplementation((key, value) => {
      if (key === 'mifosUserDetails') throw new Error('Storage full')
      write(key, value)
    })
    await expect(tab.requestSharedSession()).resolves.toBe(false)
    expect(copy).toEqual({})
    expect(http.hasSession()).toBe(false)
  })

  it('does not ask when it already has a sign-in', async () => {
    const { tab, http } = await openTabs(
      { mifosToken: 'b3duOnRhYg==' },
      { ...sessionSignIn }
    )

    await expect(tab.requestSharedSession()).resolves.toBe(false)
    expect(http.getAuthToken()).toBe('b3duOnRhYg==')
  })
})
