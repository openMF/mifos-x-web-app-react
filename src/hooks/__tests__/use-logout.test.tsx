/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { configureStore } from '@reduxjs/toolkit'
import { act, renderHook } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'

const { navigate, getOidcUserManager, invalidateAccessToken } = vi.hoisted(
  () => ({
    navigate: vi.fn(),
    getOidcUserManager: vi.fn(),
    invalidateAccessToken: vi.fn(),
  })
)

vi.mock('react-router-dom', async () => {
  const actual =
    await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return {
    ...actual,
    useNavigate: () => navigate,
  }
})

vi.mock('@/lib/oidc-config', () => ({
  getOidcUserManager,
}))

vi.mock('@/lib/two-factor', async () => {
  const actual =
    await vi.importActual<typeof import('@/lib/two-factor')>('@/lib/two-factor')
  return {
    ...actual,
    invalidateAccessToken,
  }
})

import {
  clearAuthSession,
  commitOidcSession,
  commitPasswordSession,
  getStoredAuthSessionId,
} from '@/lib/http-client'
import { getOidcPrincipal } from '@/lib/oidc-session'
import authReducer from '@/pages/login/loginSlice'
import { useLogout } from '../use-logout'

const DAY = 24 * 60 * 60 * 1000
const ALICE_USER = {
  access_token: 'alice-token',
  profile: {
    iss: 'https://idp.example.org',
    sub: 'alice-sub',
    aud: 'mifos-web',
    exp: Math.floor(Date.now() / 1000) + 3600,
    iat: Math.floor(Date.now() / 1000),
  },
}
const BOB_USER = {
  access_token: 'bob-token',
  profile: {
    iss: 'https://idp.example.org',
    sub: 'bob-sub',
    aud: 'mifos-web',
    exp: Math.floor(Date.now() / 1000) + 3600,
    iat: Math.floor(Date.now() / 1000),
  },
}

const renderUseLogout = () => {
  const store = configureStore({ reducer: { auth: authReducer } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>{children}</Provider>
  )
  return renderHook(() => useLogout(), { wrapper })
}

describe('useLogout session ownership', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    navigate.mockReset()
    getOidcUserManager.mockReset()
    invalidateAccessToken.mockReset()
    invalidateAccessToken.mockResolvedValue(true)
  })

  afterEach(() => {
    clearAuthSession()
  })

  it('does not clear or revoke a newer session started while waiting on getUser', async () => {
    let resolveGetUser!: (user: unknown) => void
    const manager = {
      getUser: vi.fn(() => new Promise(resolve => (resolveGetUser = resolve))),
      signoutRedirect: vi.fn(async () => {}),
      removeUser: vi.fn(async () => {}),
    }
    getOidcUserManager.mockReturnValue(manager)

    commitPasswordSession({
      authKey: btoa('alice:pass'),
      target: { server: 'https://localhost:8443', tenant: 'tenant1' },
      user: { userId: 1, username: 'alice' },
      twoFactor: {
        token: 'alice-tfa',
        validTo: Date.now() + DAY,
        rememberMe: false,
      },
    })

    const { result } = renderUseLogout()
    let pending!: Promise<void>
    await act(async () => {
      pending = result.current()
    })

    const newer = commitPasswordSession({
      authKey: btoa('bob:pass'),
      target: { server: 'https://other.example.org', tenant: 'tenant2' },
      user: { userId: 2, username: 'bob' },
      twoFactor: {
        token: 'bob-tfa',
        validTo: Date.now() + DAY,
        rememberMe: false,
      },
    })

    await act(async () => {
      resolveGetUser(null)
      await pending
    })

    expect(getStoredAuthSessionId()).toBe(newer.id)
    expect(invalidateAccessToken).not.toHaveBeenCalled()
    expect(manager.signoutRedirect).not.toHaveBeenCalled()
    expect(manager.removeUser).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('does not clear a newer session started while invalidating the initiating two-factor token', async () => {
    getOidcUserManager.mockReturnValue(null)

    let resolveInvalidate!: (ok: boolean) => void
    invalidateAccessToken.mockImplementation(
      () => new Promise(resolve => (resolveInvalidate = resolve))
    )

    commitPasswordSession({
      authKey: btoa('alice:pass'),
      target: { server: 'https://localhost:8443', tenant: 'tenant1' },
      user: { userId: 1, username: 'alice' },
      twoFactor: {
        token: 'alice-tfa',
        validTo: Date.now() + DAY,
        rememberMe: false,
      },
    })

    const { result } = renderUseLogout()
    let pending!: Promise<void>
    await act(async () => {
      pending = result.current()
    })
    await vi.waitFor(() =>
      expect(invalidateAccessToken).toHaveBeenCalledTimes(1)
    )

    const newer = commitPasswordSession({
      authKey: btoa('bob:pass'),
      target: { server: 'https://other.example.org', tenant: 'tenant2' },
      user: { userId: 2, username: 'bob' },
    })

    await act(async () => {
      resolveInvalidate(true)
      await pending
    })

    expect(getStoredAuthSessionId()).toBe(newer.id)
    expect(navigate).not.toHaveBeenCalled()
  })

  it('does not sign out a different OIDC principal at the provider', async () => {
    const manager = {
      getUser: vi.fn(async () => BOB_USER),
      signoutRedirect: vi.fn(async () => {}),
      removeUser: vi.fn(async () => {}),
    }
    getOidcUserManager.mockReturnValue(manager)

    commitOidcSession({
      accessToken: 'alice-token',
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      target: { server: 'https://localhost:8443', tenant: 'default' },
      principal: getOidcPrincipal(ALICE_USER),
    })

    const { result } = renderUseLogout()
    await act(async () => {
      await result.current()
    })

    expect(getStoredAuthSessionId()).toBeNull()
    expect(manager.signoutRedirect).not.toHaveBeenCalled()
    expect(manager.removeUser).not.toHaveBeenCalled()
    expect(navigate).toHaveBeenCalledWith('/login', { replace: true })
  })

  it('does not remove provider user or redirect if a newer session starts when signoutRedirect fails', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    let rejectRedirect!: (err: unknown) => void
    const manager = {
      getUser: vi.fn(async () => ALICE_USER),
      signoutRedirect: vi.fn(
        () => new Promise((_, reject) => (rejectRedirect = reject))
      ),
      removeUser: vi.fn(async () => {}),
    }
    getOidcUserManager.mockReturnValue(manager)

    commitOidcSession({
      accessToken: 'alice-token',
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      target: { server: 'https://localhost:8443', tenant: 'default' },
      principal: getOidcPrincipal(ALICE_USER),
    })

    const { result } = renderUseLogout()
    let pending!: Promise<void>
    await act(async () => {
      pending = result.current()
    })
    await vi.waitFor(() =>
      expect(manager.signoutRedirect).toHaveBeenCalledTimes(1)
    )

    const newer = commitOidcSession({
      accessToken: 'bob-token',
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      target: { server: 'https://localhost:8443', tenant: 'default' },
      principal: getOidcPrincipal(BOB_USER),
    })

    await act(async () => {
      rejectRedirect(new Error('provider offline'))
      await pending
    })

    expect(getStoredAuthSessionId()).toBe(newer.id)
    expect(manager.removeUser).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
    consoleError.mockRestore()
  })

  it('signs out the initiating Basic and matching OIDC sessions normally', async () => {
    getOidcUserManager.mockReturnValue(null)
    commitPasswordSession({
      authKey: btoa('alice:pass'),
      target: { server: 'https://localhost:8443', tenant: 'tenant1' },
      user: { userId: 1, username: 'alice' },
      twoFactor: {
        token: 'alice-tfa',
        validTo: Date.now() + DAY,
        rememberMe: false,
      },
    })

    const { result } = renderUseLogout()
    await act(async () => {
      await result.current()
    })

    expect(invalidateAccessToken).toHaveBeenCalledTimes(1)
    expect(getStoredAuthSessionId()).toBeNull()
    expect(navigate).toHaveBeenCalledWith('/login', { replace: true })

    navigate.mockReset()
    const manager = {
      getUser: vi.fn(async () => ALICE_USER),
      signoutRedirect: vi.fn(async () => {}),
      removeUser: vi.fn(async () => {}),
    }
    getOidcUserManager.mockReturnValue(manager)
    commitOidcSession({
      accessToken: 'alice-token',
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      target: { server: 'https://localhost:8443', tenant: 'default' },
      principal: getOidcPrincipal(ALICE_USER),
    })

    await act(async () => {
      await result.current()
    })

    expect(getStoredAuthSessionId()).toBeNull()
    expect(manager.signoutRedirect).toHaveBeenCalledTimes(1)
  })
})
