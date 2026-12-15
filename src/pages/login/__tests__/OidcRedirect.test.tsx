/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { configureStore } from '@reduxjs/toolkit'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import authReducer from '@/pages/login/loginSlice'
import Callback from '@/pages/login/Callback'
import OidcLoginButton from '@/pages/login/OidcLoginButton'

const { auth, signinRedirect, getUserDetails } = vi.hoisted(() => ({
  auth: {
    current: {} as Record<string, unknown>,
  },
  signinRedirect: vi.fn(),
  getUserDetails: vi.fn(),
}))

vi.mock('react-oidc-context', () => ({ useAuth: () => auth.current }))
vi.mock('@/lib/oidc-config', () => ({
  getOidcUserManager: () => null,
  isOidcUsable: () => true,
  isSilentRenewFrame: () => false,
}))
vi.mock('@/lib/axios', () => ({ default: { get: getUserDetails } }))

describe('OIDC sign-in keeps the page the user asked for', () => {
  afterEach(() => {
    cleanup()
    signinRedirect.mockReset()
    getUserDetails.mockReset()
    localStorage.clear()
  })

  it('hands the requested page to the provider redirect', () => {
    auth.current = { isLoading: false, signinRedirect }
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/login',
            state: { from: '/clients?status=active#notes' },
          },
        ]}
      >
        <OidcLoginButton />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByRole('button'))

    expect(signinRedirect).toHaveBeenCalledWith({
      state: '/clients?status=active#notes',
    })
  })

  const renderCallback = (userState: unknown) => {
    auth.current = {
      isLoading: false,
      isAuthenticated: true,
      user: {
        access_token: 'token',
        expires_at: 4102444800,
        state: userState,
      },
    }
    getUserDetails.mockResolvedValue({ data: { username: 'mifos' } })
    return render(
      <Provider store={configureStore({ reducer: { auth: authReducer } })}>
        <MemoryRouter initialEntries={['/callback']}>
          <Routes>
            <Route path="/callback" element={<Callback />} />
            <Route path="/home" element={<p>home page</p>} />
            <Route path="/clients" element={<p>clients page</p>} />
          </Routes>
        </MemoryRouter>
      </Provider>
    )
  }

  it('opens that page once the provider sends the user back', async () => {
    renderCallback('/clients?status=active#notes')

    expect(await screen.findByText('clients page')).toBeTruthy()
  })

  it('opens Home when no page was asked for', async () => {
    renderCallback(undefined)

    expect(await screen.findByText('home page')).toBeTruthy()
  })

  it('opens Home rather than a page outside the app', async () => {
    renderCallback('//evil.example/phish')

    expect(await screen.findByText('home page')).toBeTruthy()
  })
})
