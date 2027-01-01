/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { configureStore } from '@reduxjs/toolkit'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { AxiosError, type AxiosResponse } from 'axios'
import { Provider } from 'react-redux'
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { clearPendingRenewal } from '@/lib/password-renewal'
import { clearPendingVerification } from '@/lib/two-factor'
import authReducer from '@/pages/login/loginSlice'
import Login from '@/pages/login/Login'

const { loginFineract } = vi.hoisted(() => ({ loginFineract: vi.fn() }))

vi.mock('@/pages/login/loginApi', () => ({ loginFineract }))

const signedInStore = () =>
  configureStore({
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

const renderLogin = (state: unknown) =>
  render(
    <Provider store={signedInStore()}>
      <MemoryRouter initialEntries={[{ pathname: '/login', state }]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/home" element={<p>home page</p>} />
          <Route path="/clients" element={<p>clients page</p>} />
        </Routes>
      </MemoryRouter>
    </Provider>
  )

describe('Login after sign-in', () => {
  afterEach(cleanup)

  it('opens the page the user asked for before signing in', async () => {
    renderLogin({ from: '/clients?status=active' })

    expect(await screen.findByText('clients page')).toBeTruthy()
  })

  it('opens Home when no page was asked for', async () => {
    renderLogin(null)

    expect(await screen.findByText('home page')).toBeTruthy()
  })

  it('opens Home rather than a page outside the app', async () => {
    renderLogin({ from: '//evil.example' })

    expect(await screen.findByText('home page')).toBeTruthy()
  })
})

const StateStub = ({ label }: { label: string }) => (
  <>
    <p>{label}</p>
    <p data-testid="state">{JSON.stringify(useLocation().state)}</p>
  </>
)

const signedOutStore = () => configureStore({ reducer: { auth: authReducer } })

const renderSignedOutLogin = (state: unknown) =>
  render(
    <Provider store={signedOutStore()}>
      <MemoryRouter initialEntries={[{ pathname: '/login', state }]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/two-factor"
            element={<StateStub label="two-factor page" />}
          />
          <Route
            path="/renew-password"
            element={<StateStub label="renew-password page" />}
          />
        </Routes>
      </MemoryRouter>
    </Provider>
  )

const signIn = () => {
  fireEvent.change(screen.getByPlaceholderText('Username / Email'), {
    target: { value: 'mifos' },
  })
  fireEvent.change(screen.getByPlaceholderText('Password'), {
    target: { value: 'password' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Login' }))
}

describe('Login hand-off to the next sign-in step', () => {
  afterEach(() => {
    cleanup()
    loginFineract.mockReset()
    clearPendingRenewal()
    clearPendingVerification()
    localStorage.clear()
  })

  it('passes the requested page on to the one-time code page', async () => {
    loginFineract.mockResolvedValue({
      isTwoFactorAuthenticationRequired: true,
    })
    renderSignedOutLogin({ from: '/clients?status=active' })

    signIn()

    expect(await screen.findByText('two-factor page')).toBeTruthy()
    expect(JSON.parse(screen.getByTestId('state').textContent ?? '')).toEqual({
      from: '/clients?status=active',
    })
  })

  it('passes the requested page on to the new password page', async () => {
    loginFineract.mockRejectedValue(
      new AxiosError('Forbidden', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 403,
        data: {
          shouldRenewPassword: true,
          userId: 5,
          base64EncodedAuthenticationKey: 'a2V5',
        },
      } as AxiosResponse)
    )
    renderSignedOutLogin({ from: '/clients?status=active' })

    signIn()

    expect(await screen.findByText('renew-password page')).toBeTruthy()
    expect(JSON.parse(screen.getByTestId('state').textContent ?? '')).toEqual({
      from: '/clients?status=active',
    })
  })
})

describe('Login redirect after sign-in', () => {
  afterEach(cleanup)

  it('replaces the sign-in page in history so Back does not return to it', async () => {
    const GoBack = () => {
      const navigate = useNavigate()
      return <button onClick={() => navigate(-1)}>back</button>
    }
    render(
      <Provider store={signedInStore()}>
        <MemoryRouter
          initialEntries={[
            { pathname: '/start' },
            { pathname: '/login', state: { from: '/clients' } },
          ]}
          initialIndex={1}
        >
          <Routes>
            <Route path="/start" element={<p>start page</p>} />
            <Route path="/login" element={<Login />} />
            <Route path="/clients" element={<GoBack />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    )

    fireEvent.click(await screen.findByText('back'))

    expect(await screen.findByText('start page')).toBeTruthy()
  })
})
