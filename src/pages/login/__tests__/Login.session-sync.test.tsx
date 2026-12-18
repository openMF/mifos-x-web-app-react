/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { store } from '@/app/store'
import { usePermissions } from '@/hooks/use-permissions'
import {
  AUTH_SESSION_KEY,
  clearAuthSession,
  commitOidcSession,
  commitPasswordSession,
  setOidcToken,
} from '@/lib/http-client'
import Login from '@/pages/login/Login'
import { logout, setUser } from '@/pages/login/loginSlice'
import ProtectedRoutes from '@/router/ProtectedRoutes'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
  Trans: ({ i18nKey }: { i18nKey: string }) => <span>{i18nKey}</span>,
}))

vi.mock('@/components/custom/language-switcher/LanguageSwitcher', () => ({
  LanguageSwitcher: () => <div data-testid="lang-switcher" />,
}))

vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ isDark: false, setTheme: vi.fn() }),
}))

const LocationProbe = () => {
  const location = useLocation()
  return <div data-testid="pathname">{location.pathname}</div>
}

const PermissionsProbe = () => {
  const { can, permissions } = usePermissions()
  return (
    <div data-testid="perms">
      {permissions?.join(',') ?? 'NONE'}|
      {can('ALL_FUNCTIONS') ? 'ALL' : 'NO_ALL'}:
      {can('READ_OFFICE') ? 'OFFICE' : 'NO_OFFICE'}
    </div>
  )
}

const renderRoutes = (initialEntry: string) =>
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <LocationProbe />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<ProtectedRoutes />}>
            <Route
              path="/home"
              element={
                <div>
                  Home Page
                  <PermissionsProbe />
                </div>
              }
            />
            <Route
              path="/organization/investors"
              element={
                <div>
                  Investors Route
                  <PermissionsProbe />
                </div>
              }
            />
          </Route>
        </Routes>
      </MemoryRouter>
    </Provider>
  )

describe('cross-tab session sync between ProtectedRoutes, Login, and Redux', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    store.dispatch(logout())
  })

  afterEach(() => {
    cleanup()
    clearAuthSession()
  })

  it('lands stably on /login without redirecting back to /home after a cross-tab sign-out', async () => {
    commitPasswordSession({
      authKey: btoa('alice:synthetic-pass'),
      target: { server: 'https://localhost:8443', tenant: 'default' },
      user: { userId: 1, username: 'alice' },
      details: {
        userId: 1,
        username: 'alice',
        permissions: ['ALL_FUNCTIONS'],
      },
    })

    expect(store.getState().auth.isAuthenticated).toBe(true)
    expect(store.getState().auth.user?.permissions).toEqual(['ALL_FUNCTIONS'])

    renderRoutes('/organization/investors')
    expect(screen.getByTestId('pathname').textContent).toBe(
      '/organization/investors'
    )
    expect(screen.getByTestId('perms').textContent).toBe(
      'ALL_FUNCTIONS|ALL:OFFICE'
    )

    // Simulate Tab 2 signing out (storage event only fires in sibling tabs).
    await act(async () => {
      localStorage.removeItem(AUTH_SESSION_KEY)
      localStorage.removeItem('mifosToken')
      localStorage.removeItem('mifosUserDetails')
      window.dispatchEvent(
        new StorageEvent('storage', { key: AUTH_SESSION_KEY, newValue: null })
      )
    })

    await waitFor(() =>
      expect(screen.getByTestId('pathname').textContent).toBe('/login')
    )
    expect(screen.getByText('auth:login.submit')).toBeTruthy()
    expect(store.getState().auth.isAuthenticated).toBe(false)
    expect(store.getState().auth.user).toBeNull()

    // Even if Redux somehow still held a stale user while session is null,
    // Login uses live session state and must stay on /login.
    await act(async () => {
      store.dispatch(
        setUser({
          userId: 1,
          username: 'stale-alice',
          permissions: ['ALL_FUNCTIONS'],
        })
      )
    })
    expect(screen.getByTestId('pathname').textContent).toBe('/login')
  })

  it('replaces Redux user and UI permissions on cross-tab session replacement and clears them when the new user has none', async () => {
    commitPasswordSession({
      authKey: btoa('alice:synthetic-pass'),
      target: { server: 'https://localhost:8443', tenant: 'default' },
      user: { userId: 1, username: 'alice' },
      details: {
        userId: 1,
        username: 'alice',
        permissions: ['ALL_FUNCTIONS'],
      },
    })

    renderRoutes('/organization/investors')
    expect(screen.getByTestId('perms').textContent).toBe(
      'ALL_FUNCTIONS|ALL:OFFICE'
    )

    // Simulate Tab 2 replacing alice with bob (restricted permissions).
    const bobSession = JSON.stringify({
      id: 'tab2-bob-session',
      credential: btoa('bob:synthetic-pass'),
      details: { username: 'bob', permissions: ['READ_OFFICE'] },
      mode: 'basic',
      server: 'https://localhost:8443',
      tenant: 'default',
    })
    await act(async () => {
      localStorage.setItem('mifosToken', btoa('bob:synthetic-pass'))
      localStorage.setItem(
        'mifosUserDetails',
        JSON.stringify({
          userId: 2,
          username: 'bob',
          permissions: ['READ_OFFICE'],
        })
      )
      localStorage.setItem(AUTH_SESSION_KEY, bobSession)
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: AUTH_SESSION_KEY,
          newValue: bobSession,
        })
      )
    })

    expect(screen.getByTestId('pathname').textContent).toBe(
      '/organization/investors'
    )
    expect(screen.getByTestId('perms').textContent).toBe(
      'READ_OFFICE|NO_ALL:OFFICE'
    )
    expect(store.getState().auth.user?.username).toBe('bob')

    // Simulate Tab 2 replacing bob with a user who explicitly has no permissions.
    const emptyPermsSession = JSON.stringify({
      id: 'tab2-empty-perms-session',
      credential: btoa('viewer:synthetic-pass'),
      details: { username: 'viewer', permissions: [] },
      mode: 'basic',
      server: 'https://localhost:8443',
      tenant: 'default',
    })
    await act(async () => {
      localStorage.setItem('mifosToken', btoa('viewer:synthetic-pass'))
      localStorage.setItem(
        'mifosUserDetails',
        JSON.stringify({
          userId: 3,
          username: 'viewer',
          permissions: [],
        })
      )
      localStorage.setItem(AUTH_SESSION_KEY, emptyPermsSession)
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: AUTH_SESSION_KEY,
          newValue: emptyPermsSession,
        })
      )
    })

    expect(screen.getByTestId('perms').textContent).toBe('|NO_ALL:NO_OFFICE')
    expect(store.getState().auth.isAuthenticated).toBe(true)
    expect(store.getState().auth.user?.username).toBe('viewer')

    // Simulate Tab 2 replacing viewer with a user whose response omitted permissions.
    const charlieSession = JSON.stringify({
      id: 'tab2-charlie-session',
      credential: btoa('charlie:synthetic-pass'),
      details: null,
      mode: 'basic',
      server: 'https://localhost:8443',
      tenant: 'default',
    })
    await act(async () => {
      localStorage.setItem('mifosToken', btoa('charlie:synthetic-pass'))
      localStorage.removeItem('mifosUserDetails')
      localStorage.setItem(AUTH_SESSION_KEY, charlieSession)
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: AUTH_SESSION_KEY,
          newValue: charlieSession,
        })
      )
    })

    // permissions is cleared to undefined (not inherited from prior users);
    // hasPermission(undefined, ...) intentionally allows UI controls per permissions.ts.
    expect(screen.getByTestId('perms').textContent).toBe('NONE|ALL:OFFICE')
    expect(store.getState().auth.isAuthenticated).toBe(true)
    expect(store.getState().auth.user).toBeNull()
  })

  it('redirects from /login to /home once a session commits without error on same-tab logout', async () => {
    renderRoutes('/login')
    expect(screen.getByTestId('pathname').textContent).toBe('/login')

    await act(async () => {
      commitPasswordSession({
        authKey: btoa('alice:synthetic-pass'),
        target: { server: 'https://localhost:8443', tenant: 'default' },
        user: { userId: 1, username: 'alice' },
        details: {
          userId: 1,
          username: 'alice',
          permissions: ['READ_OFFICE'],
        },
      })
    })

    await waitFor(() =>
      expect(screen.getByTestId('pathname').textContent).toBe('/home')
    )
    expect(screen.getByTestId('perms').textContent).toBe(
      'READ_OFFICE|NO_ALL:OFFICE'
    )

    // Same-tab logout must not throw a Redux nested-dispatch error.
    await act(async () => {
      store.dispatch(logout())
    })
    await waitFor(() =>
      expect(screen.getByTestId('pathname').textContent).toBe('/login')
    )
    expect(store.getState().auth.isAuthenticated).toBe(false)
    expect(store.getState().auth.user).toBeNull()
  })

  it('keeps an expired OIDC session on /login until a fresh token arrives', async () => {
    let sessionId = ''
    await act(async () => {
      sessionId = commitOidcSession({
        accessToken: 'expired-oidc',
        expiresAt: Math.floor(Date.now() / 1000) - 60,
        target: { server: 'https://localhost:8443', tenant: 'default' },
        principal: JSON.stringify(['https://idp.example.org', 'alice-sub']),
      }).id
    })

    renderRoutes('/login')
    await waitFor(() =>
      expect(screen.getByTestId('pathname').textContent).toBe('/login')
    )

    await act(async () => {
      setOidcToken('fresh-oidc', Math.floor(Date.now() / 1000) + 600, sessionId)
    })
    await waitFor(() =>
      expect(screen.getByTestId('pathname').textContent).toBe('/home')
    )
  })
})
