/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { configureStore } from '@reduxjs/toolkit'
import { act, cleanup, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { useSessionSync } from '@/hooks/use-session-sync'
import {
  isOidcSessionEstablished,
  markOidcSessionEstablished,
  SIGN_OUTS_KEY,
} from '@/lib/oidc-session'
import authReducer from '@/pages/login/loginSlice'

const Page = () => {
  useSessionSync()
  return <p>clients page</p>
}

const renderSignedIn = (path = '/clients') => {
  const store = configureStore({
    reducer: { auth: authReducer },
    preloadedState: {
      auth: {
        loading: false,
        user: { username: 'mifos', permissions: [] },
        error: null,
        isAuthenticated: true,
      },
    },
  })
  const view = render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/clients" element={<Page />} />
          <Route path="/login" element={<p>login page</p>} />
        </Routes>
      </MemoryRouter>
    </Provider>
  )
  return Object.assign(store, { unmount: view.unmount })
}

// What another tab's change to the shared localStorage looks like here.
const otherTab = (key: string, newValue: string | null) => {
  if (newValue === null) localStorage.removeItem(key)
  else localStorage.setItem(key, newValue)
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key, newValue }))
  })
}

describe('useSessionSync', () => {
  beforeEach(() => localStorage.setItem('mifosToken', 'bWlmb3M6cGFzc3dvcmQ='))

  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('signs this tab out when another tab signs out', () => {
    const store = renderSignedIn()

    otherTab('mifosToken', null)

    expect(screen.getByText('login page')).toBeTruthy()
    expect(store.getState().auth.isAuthenticated).toBe(false)
    expect(store.getState().auth.user).toBeNull()
  })

  it('signs this tab out when another tab clears all storage', () => {
    renderSignedIn()

    localStorage.clear()
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: null }))
    })

    expect(screen.getByText('login page')).toBeTruthy()
    expect(localStorage.getItem(SIGN_OUTS_KEY)).toBe('1')
  })

  it('stays signed in when another tab changes something else', () => {
    const store = renderSignedIn()

    otherTab('mifosTheme', 'dark')

    expect(screen.getByText('clients page')).toBeTruthy()
    expect(store.getState().auth.isAuthenticated).toBe(true)
  })

  it('leaves an expired OIDC session to its renewal when another key changes', () => {
    localStorage.removeItem('mifosToken')
    localStorage.setItem('mifosOidcAccessToken', 'oidc-token')
    localStorage.setItem(
      'mifosOidcExpiresAt',
      String(Math.floor(Date.now() / 1000) - 60)
    )
    renderSignedIn()

    otherTab('mifosTheme', 'dark')

    expect(screen.getByText('clients page')).toBeTruthy()
  })

  it('stays signed in while an OIDC session is still stored', () => {
    localStorage.setItem('mifosOidcAccessToken', 'oidc-token')
    renderSignedIn()

    otherTab('mifosToken', null)

    expect(screen.getByText('clients page')).toBeTruthy()
  })

  it('signs this tab out when another tab signs out an OIDC session', () => {
    localStorage.removeItem('mifosToken')
    localStorage.setItem('mifosOidcAccessToken', 'oidc-token')
    localStorage.setItem(
      'mifosOidcExpiresAt',
      String(Math.floor(Date.now() / 1000) + 3600)
    )
    markOidcSessionEstablished()
    const store = renderSignedIn()

    localStorage.removeItem('mifosOidcAccessToken')
    otherTab(SIGN_OUTS_KEY, '1')

    expect(screen.getByText('login page')).toBeTruthy()
    expect(isOidcSessionEstablished()).toBe(false)
    expect(store.getState().auth.isAuthenticated).toBe(false)
    expect(store.getState().auth.user).toBeNull()
  })

  it('stays signed in when another tab drops an expired OIDC token', () => {
    localStorage.removeItem('mifosToken')
    localStorage.setItem('mifosOidcAccessToken', 'oidc-token')
    markOidcSessionEstablished()
    const store = renderSignedIn()

    otherTab('mifosOidcAccessToken', null)

    expect(screen.getByText('clients page')).toBeTruthy()
    expect(isOidcSessionEstablished()).toBe(true)
    expect(store.getState().auth.isAuthenticated).toBe(true)
  })

  it('stays signed in when another tab signs in with different credentials', () => {
    const store = renderSignedIn()

    otherTab('mifosToken', 'b3RoZXI6cGFzcw==')

    expect(screen.getByText('clients page')).toBeTruthy()
    expect(store.getState().auth.isAuthenticated).toBe(true)
    expect(store.getState().auth.user).toEqual({
      username: 'mifos',
      permissions: [],
    })
  })

  it('leaves the login page alone when another tab signs out', () => {
    const store = renderSignedIn('/login')

    otherTab('mifosToken', null)

    expect(screen.getByText('login page')).toBeTruthy()
    expect(store.getState().auth.isAuthenticated).toBe(true)
    expect(store.getState().auth.user).toEqual({
      username: 'mifos',
      permissions: [],
    })
  })

  it('ignores storage events after the page is unmounted', () => {
    const store = renderSignedIn()
    store.unmount()

    expect(() => otherTab('mifosToken', null)).not.toThrow()

    expect(store.getState().auth.isAuthenticated).toBe(true)
    expect(store.getState().auth.user).toEqual({
      username: 'mifos',
      permissions: [],
    })
  })
})
