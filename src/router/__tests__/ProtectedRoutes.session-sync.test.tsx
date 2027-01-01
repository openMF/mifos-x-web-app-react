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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import authReducer from '@/pages/login/loginSlice'
import ProtectedRoutes from '@/router/ProtectedRoutes'

vi.mock('@/hooks/use-password-expiry', () => ({ usePasswordExpiry: () => {} }))
vi.mock('@/hooks/use-two-factor-required', () => ({
  useTwoFactorRequired: () => {},
}))

const renderProtected = () => {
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
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/clients']}>
        <Routes>
          <Route element={<ProtectedRoutes />}>
            <Route path="/clients" element={<p>clients page</p>} />
          </Route>
          <Route path="/login" element={<p>login page</p>} />
        </Routes>
      </MemoryRouter>
    </Provider>
  )
  return store
}

describe('ProtectedRoutes', () => {
  beforeEach(() => localStorage.setItem('mifosToken', 'bWlmb3M6cGFzc3dvcmQ='))

  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('signs the protected pages out when another tab signs out', () => {
    const store = renderProtected()
    expect(screen.getByText('clients page')).toBeTruthy()

    localStorage.removeItem('mifosToken')
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: 'mifosToken', newValue: null })
      )
    })

    expect(screen.getByText('login page')).toBeTruthy()
    expect(store.getState().auth.isAuthenticated).toBe(false)
    expect(store.getState().auth.user).toBeNull()
  })
})
