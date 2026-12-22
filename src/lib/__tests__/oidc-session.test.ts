/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErrorResponse, ErrorTimeout } from 'oidc-client-ts'
import type { User, UserManager } from 'oidc-client-ts'

type UserLoadedHandler = (user: User) => void
type SilentRenewErrorHandler = (error: Error) => void

interface FakeManagerControl {
  manager: UserManager | null
  emitUserLoaded: (user: User) => void
  emitSilentRenewError: (error: Error) => void
  getUser: ReturnType<typeof vi.fn>
  signinSilent: ReturnType<typeof vi.fn>
  removeUser: ReturnType<typeof vi.fn>
}

function createFakeManager(options?: {
  nullManager?: boolean
  automaticSilentRenew?: boolean
  expiringNotificationSeconds?: number
  silentRequestTimeoutSeconds?: number
}): FakeManagerControl {
  const userLoadedHandlers = new Set<UserLoadedHandler>()
  const silentRenewErrorHandlers = new Set<SilentRenewErrorHandler>()

  const getUser = vi.fn<() => Promise<User | null>>().mockResolvedValue(null)
  const signinSilent = vi
    .fn<() => Promise<User | null>>()
    .mockResolvedValue(null)
  const removeUser = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)

  if (options?.nullManager) {
    return {
      manager: null,
      emitUserLoaded: () => {},
      emitSilentRenewError: () => {},
      getUser,
      signinSilent,
      removeUser,
    }
  }

  const manager = {
    settings: {
      automaticSilentRenew: options?.automaticSilentRenew ?? true,
      accessTokenExpiringNotificationTimeInSeconds:
        options?.expiringNotificationSeconds ?? 60,
      silentRequestTimeoutInSeconds: options?.silentRequestTimeoutSeconds ?? 10,
    },
    events: {
      addUserLoaded: (handler: UserLoadedHandler) => {
        userLoadedHandlers.add(handler)
        return () => {
          userLoadedHandlers.delete(handler)
        }
      },
      addSilentRenewError: (handler: SilentRenewErrorHandler) => {
        silentRenewErrorHandlers.add(handler)
        return () => {
          silentRenewErrorHandlers.delete(handler)
        }
      },
      addAccessTokenExpiring: () => () => {},
    },
    stopSilentRenew: () => {},
    startSilentRenew: () => {},
    getUser,
    signinSilent,
    removeUser,
  } as unknown as UserManager

  return {
    manager,
    emitUserLoaded: user => {
      for (const handler of userLoadedHandlers) handler(user)
    },
    emitSilentRenewError: error => {
      for (const handler of silentRenewErrorHandlers) handler(error)
    },
    getUser,
    signinSilent,
    removeUser,
  }
}

function makeUser(overrides: Partial<User> = {}): User {
  return {
    access_token: 'fresh-token',
    expires_at: Math.floor(Date.now() / 1000) + 300,
    expired: false,
    expires_in: 300,
    refresh_token: 'refresh-1',
    ...overrides,
  } as unknown as User
}

async function setup(options?: {
  storedToken?: string | null
  online?: boolean
  nullManager?: boolean
  automaticSilentRenew?: boolean
  expiringNotificationSeconds?: number
  silentRequestTimeoutSeconds?: number
}) {
  vi.resetModules()

  let storedOidcToken: string | null = options?.storedToken ?? null
  const setOidcToken = vi.fn((token: string) => {
    storedOidcToken = token
  })
  const clearOidcToken = vi.fn(() => {
    storedOidcToken = null
  })
  const getOidcToken = vi.fn(() => storedOidcToken)

  const control = createFakeManager(options)

  vi.doMock('@/lib/http-client', () => ({
    getOidcToken,
    setOidcToken,
    clearOidcToken,
  }))
  vi.doMock('@/lib/oidc-config', () => ({
    getOidcUserManager: () => control.manager,
  }))

  vi.stubGlobal('navigator', { onLine: options?.online ?? true })

  // Only the count of sign-outs is read from it, the token is mocked above.
  const stored = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  })

  const session = await import('../oidc-session')

  return {
    session,
    control,
    setOidcToken,
    clearOidcToken,
    getOidcToken,
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.doUnmock('@/lib/http-client')
  vi.doUnmock('@/lib/oidc-config')
})

describe('session establishment state', () => {
  it('starts unestablished when no OIDC token is in storage', async () => {
    const { session } = await setup({ storedToken: null })
    expect(session.isOidcSessionEstablished()).toBe(false)
  })

  it('starts established when a stored OIDC token already exists on load', async () => {
    const { session } = await setup({ storedToken: 'existing-token' })
    expect(session.isOidcSessionEstablished()).toBe(true)
  })

  it('marks session established when markOidcSessionEstablished is called', async () => {
    const { session } = await setup({ storedToken: null })
    session.markOidcSessionEstablished()
    expect(session.isOidcSessionEstablished()).toBe(true)
  })
})

describe('background renewal event subscriptions', () => {
  it('mirrors renewed access tokens when the session is established', async () => {
    const { session, control, setOidcToken } = await setup()
    session.markOidcSessionEstablished()

    control.emitUserLoaded(
      makeUser({ access_token: 'bg-token', expires_at: 9999 })
    )

    expect(setOidcToken).toHaveBeenCalledWith('bg-token', 9999)
  })

  it('ignores userLoaded events before the session is established', async () => {
    const { control, setOidcToken } = await setup({ storedToken: null })

    control.emitUserLoaded(makeUser({ access_token: 'unvalidated-token' }))

    expect(setOidcToken).not.toHaveBeenCalled()
  })

  it('ignores userLoaded events without an access token', async () => {
    const { session, control, setOidcToken } = await setup()
    session.markOidcSessionEstablished()

    control.emitUserLoaded(makeUser({ access_token: '' }))

    expect(setOidcToken).not.toHaveBeenCalled()
  })

  it('logs silentRenewError without throwing', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { control } = await setup()

    control.emitSilentRenewError(new Error('silent failure'))

    expect(errorSpy).toHaveBeenCalledWith(
      'OIDC silent renewal failed',
      expect.any(Error)
    )
  })
})

describe('endOidcSession', () => {
  it('clears the established flag, mirrored token, and UserManager user', async () => {
    const { session, control, clearOidcToken } = await setup({
      storedToken: 'token-1',
    })

    await session.endOidcSession()

    expect(session.isOidcSessionEstablished()).toBe(false)
    expect(clearOidcToken).toHaveBeenCalledTimes(1)
    expect(control.removeUser).toHaveBeenCalledTimes(1)
  })

  it('handles a null UserManager safely', async () => {
    const { session, clearOidcToken } = await setup({
      storedToken: 'token-1',
      nullManager: true,
    })

    await expect(session.endOidcSession()).resolves.toBeUndefined()
    expect(session.isOidcSessionEstablished()).toBe(false)
    expect(clearOidcToken).toHaveBeenCalledTimes(1)
  })

  it('logs and swallows errors thrown by removeUser', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { session, control, clearOidcToken } = await setup({
      storedToken: 'token-1',
    })
    control.removeUser.mockRejectedValueOnce(new Error('storage locked'))

    await expect(session.endOidcSession()).resolves.toBeUndefined()

    expect(session.isOidcSessionEstablished()).toBe(false)
    expect(clearOidcToken).toHaveBeenCalledTimes(1)
    expect(errorSpy).toHaveBeenCalledWith(
      'Could not clear the stored OIDC user',
      expect.any(Error)
    )
  })
})

describe('renewOidcSession', () => {
  it('returns unavailable when there is no UserManager', async () => {
    const { session } = await setup({ nullManager: true })
    await expect(session.renewOidcSession('stale')).resolves.toEqual({
      status: 'unavailable',
    })
  })

  it('adopts an already-renewed unexpired token from storage without calling signinSilent', async () => {
    const { session, control, setOidcToken } = await setup()
    control.getUser.mockResolvedValue(
      makeUser({
        access_token: 'newer-token',
        expires_at: 5000,
        expired: false,
      })
    )

    const outcome = await session.renewOidcSession('stale-token')

    expect(outcome).toEqual({ status: 'renewed', token: 'newer-token' })
    expect(setOidcToken).toHaveBeenCalledWith('newer-token', 5000)
    expect(control.signinSilent).not.toHaveBeenCalled()
  })

  it('ignores stored tokens that are expired or identical to staleToken', async () => {
    const { session, control, setOidcToken } = await setup()
    control.getUser
      .mockResolvedValueOnce(
        makeUser({ access_token: 'stale-token', expired: false })
      )
      .mockResolvedValueOnce(
        makeUser({ access_token: 'expired-other-token', expired: true })
      )
    control.signinSilent.mockResolvedValueOnce(
      makeUser({ access_token: 'brand-new', expires_at: 8000 })
    )

    const outcome = await session.renewOidcSession('stale-token')

    expect(outcome).toEqual({ status: 'renewed', token: 'brand-new' })
    expect(setOidcToken).toHaveBeenCalledTimes(1)
    expect(setOidcToken).toHaveBeenCalledWith('brand-new', 8000)
    expect(control.signinSilent).toHaveBeenCalledTimes(1)
  })

  it('ignores a stored token with a different value when it is expired', async () => {
    const { session, control, setOidcToken } = await setup()
    control.getUser.mockResolvedValue(
      makeUser({ access_token: 'expired-different-token', expired: true })
    )
    control.signinSilent.mockResolvedValueOnce(
      makeUser({ access_token: 'brand-new', expires_at: 8000 })
    )

    const outcome = await session.renewOidcSession('stale-token')

    expect(outcome).toEqual({ status: 'renewed', token: 'brand-new' })
    expect(setOidcToken).toHaveBeenCalledTimes(1)
    expect(setOidcToken).toHaveBeenCalledWith('brand-new', 8000)
    expect(control.signinSilent).toHaveBeenCalledTimes(1)
  })

  it('returns unavailable when signinSilent resolves without an access token', async () => {
    const { session, control } = await setup()
    control.getUser.mockResolvedValue(makeUser({ access_token: 'stale' }))
    control.signinSilent.mockResolvedValue(null)

    await expect(session.renewOidcSession('stale')).resolves.toEqual({
      status: 'unavailable',
    })
  })

  it('shares a single in-flight renewal across concurrent callers and clears afterwards', async () => {
    const { session, control } = await setup()
    control.getUser.mockResolvedValue(makeUser({ access_token: 'stale' }))

    let resolveSilent!: (user: User) => void
    control.signinSilent.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveSilent = resolve
        })
    )

    const first = session.renewOidcSession('stale')
    const second = session.renewOidcSession('stale')

    await vi.waitFor(() => {
      expect(control.signinSilent).toHaveBeenCalledTimes(1)
    })

    resolveSilent(makeUser({ access_token: 'shared-token' }))

    await expect(Promise.all([first, second])).resolves.toEqual([
      { status: 'renewed', token: 'shared-token' },
      { status: 'renewed', token: 'shared-token' },
    ])

    // Subsequent call starts a fresh signinSilent
    control.getUser.mockResolvedValue(
      makeUser({ access_token: 'shared-token' })
    )
    control.signinSilent.mockResolvedValueOnce(
      makeUser({ access_token: 'next-token' })
    )
    await expect(session.renewOidcSession('shared-token')).resolves.toEqual({
      status: 'renewed',
      token: 'next-token',
    })
    expect(control.signinSilent).toHaveBeenCalledTimes(2)
  })

  it('returns invalid on fatal OAuth ErrorResponse outside the automatic renewal window', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { session, control } = await setup({
      expiringNotificationSeconds: 60,
    })
    control.getUser.mockResolvedValue(
      makeUser({ access_token: 'stale', expires_in: 300 })
    )
    control.signinSilent.mockRejectedValueOnce(
      new ErrorResponse({ error: 'invalid_grant' })
    )

    const outcome = await session.renewOidcSession('stale')

    expect(outcome).toEqual({ status: 'invalid' })
    expect(errorSpy).toHaveBeenCalled()
  })

  it('returns unavailable on non-fatal OAuth ErrorResponse', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { session, control } = await setup()
    control.getUser.mockResolvedValue(makeUser({ access_token: 'stale' }))
    control.signinSilent.mockRejectedValueOnce(
      new ErrorResponse({ error: 'temporarily_unavailable' })
    )

    const outcome = await session.renewOidcSession('stale')

    expect(outcome).toEqual({ status: 'unavailable' })
    expect(errorSpy).toHaveBeenCalled()
  })

  it('waits for an in-progress automatic renewal on invalid_grant inside the expiring window', async () => {
    const { session, control, setOidcToken } = await setup({
      automaticSilentRenew: true,
      expiringNotificationSeconds: 60,
    })
    control.getUser.mockResolvedValue(
      makeUser({ access_token: 'stale', expires_in: 30 })
    )
    control.signinSilent.mockRejectedValueOnce(
      new ErrorResponse({ error: 'invalid_grant' })
    )

    const promise = session.renewOidcSession('stale')
    await vi.waitFor(() => {
      expect(control.signinSilent).toHaveBeenCalledTimes(1)
    })

    control.emitUserLoaded(
      makeUser({ access_token: 'auto-renewed', expires_at: 7777 })
    )

    await expect(promise).resolves.toEqual({
      status: 'renewed',
      token: 'auto-renewed',
    })
    expect(setOidcToken).toHaveBeenCalledWith('auto-renewed', 7777)
  })

  it('returns invalid if the competing automatic renewal emits silentRenewError with no new token', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { session, control } = await setup({
      automaticSilentRenew: true,
      expiringNotificationSeconds: 60,
    })
    control.getUser.mockResolvedValue(
      makeUser({ access_token: 'stale', expires_in: 10 })
    )
    control.signinSilent.mockRejectedValueOnce(
      new ErrorResponse({ error: 'login_required' })
    )

    const promise = session.renewOidcSession('stale')
    await vi.waitFor(() => {
      expect(control.signinSilent).toHaveBeenCalledTimes(1)
    })

    control.emitSilentRenewError(new Error('failed'))

    await expect(promise).resolves.toEqual({ status: 'invalid' })
  })

  it('times out waiting for automatic renewal when neither event fires', async () => {
    vi.useFakeTimers()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { session, control } = await setup({
      automaticSilentRenew: true,
      expiringNotificationSeconds: 60,
      silentRequestTimeoutSeconds: 5,
    })
    control.getUser.mockResolvedValue(
      makeUser({ access_token: 'stale', expires_in: 15 })
    )
    control.signinSilent.mockRejectedValueOnce(
      new ErrorResponse({ error: 'invalid_grant' })
    )

    let settled = false
    const promise = session.renewOidcSession('stale').finally(() => {
      settled = true
    })

    await vi.advanceTimersByTimeAsync(5999)
    expect(settled).toBe(false)

    await vi.advanceTimersByTimeAsync(1)
    expect(settled).toBe(true)

    await expect(promise).resolves.toEqual({ status: 'invalid' })
  })

  it('returns invalid when iframe silent renewal times out while online', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { session, control } = await setup({ online: true })
    control.getUser.mockResolvedValue(
      makeUser({ access_token: 'stale', refresh_token: undefined })
    )
    control.signinSilent.mockRejectedValueOnce(
      new ErrorTimeout('frame timeout')
    )

    const outcome = await session.renewOidcSession('stale')

    expect(outcome).toEqual({ status: 'invalid' })
    expect(errorSpy).toHaveBeenCalled()
  })

  it('returns unavailable when iframe silent renewal times out while offline', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { session, control } = await setup({ online: false })
    control.getUser.mockResolvedValue(
      makeUser({ access_token: 'stale', refresh_token: undefined })
    )
    control.signinSilent.mockRejectedValueOnce(
      new ErrorTimeout('frame timeout')
    )

    await expect(session.renewOidcSession('stale')).resolves.toEqual({
      status: 'unavailable',
    })
  })

  it('returns unavailable when refresh-token renewal times out even while online', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { session, control } = await setup({ online: true })
    control.getUser.mockResolvedValue(
      makeUser({ access_token: 'stale', refresh_token: 'rt-1' })
    )
    control.signinSilent.mockRejectedValueOnce(
      new ErrorTimeout('network timeout')
    )

    await expect(session.renewOidcSession('stale')).resolves.toEqual({
      status: 'unavailable',
    })
  })

  it('returns renewed if another path updated the token while signinSilent failed', async () => {
    const { session, control, setOidcToken } = await setup()
    control.getUser
      .mockResolvedValueOnce(makeUser({ access_token: 'stale' })) // initial tokenNewerThan
      .mockResolvedValueOnce(makeUser({ access_token: 'stale' })) // requestRenewal current user
      .mockResolvedValueOnce(
        makeUser({ access_token: 'adopted-after-error', expires_at: 9000 })
      ) // catch tokenNewerThan
    control.signinSilent.mockRejectedValueOnce(new Error('race error'))

    const outcome = await session.renewOidcSession('stale')

    expect(outcome).toEqual({
      status: 'renewed',
      token: 'adopted-after-error',
    })
    expect(setOidcToken).toHaveBeenCalledWith('adopted-after-error', 9000)
  })
})
