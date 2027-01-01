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
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const TOKEN_KEY = 'mifosOidcAccessToken'

const sdk = vi.hoisted(() => {
  const user = {
    access_token: 'first-token',
    refresh_token: 'refresh',
    id_token: 'first-id-token',
  }
  return {
    user,
    finishRenewal: (_user: object) => {},
    manager: {
      settings: { authority: 'https://idp.example.org', client_id: 'web' },
      events: {
        addUserLoaded: () => () => {},
        addSilentRenewError: () => () => {},
        addAccessTokenExpiring: () => () => {},
        unload: async () => {},
      },
      stopSilentRenew: () => {},
      startSilentRenew: () => {},
      getUser: async () => user,
      signinSilent: vi.fn(),
      signoutRedirect: vi.fn(async () => {}),
    },
  }
})

vi.mock('@/lib/oidc-config', () => ({
  getOidcUserManager: () => sdk.manager,
}))

import { useLogout } from '@/hooks/use-logout'
import {
  markOidcSessionEstablished,
  renewOidcSession,
} from '@/lib/oidc-session'
import authReducer from '@/pages/login/loginSlice'

const SignOut = () => {
  const signOut = useLogout()
  return <button onClick={() => void signOut()}>Sign out</button>
}

const renderSignOut = () =>
  render(
    <Provider store={configureStore({ reducer: { auth: authReducer } })}>
      <MemoryRouter>
        <SignOut />
      </MemoryRouter>
    </Provider>
  )

describe('useLogout with an OIDC session', () => {
  beforeEach(() => {
    localStorage.setItem(TOKEN_KEY, 'first-token')
    markOidcSessionEstablished()
    sdk.manager.signinSilent.mockImplementation(
      () =>
        new Promise(resolve => {
          sdk.finishRenewal = resolve
        })
    )
  })

  afterEach(() => {
    cleanup()
    localStorage.clear()
    vi.clearAllMocks()
  })

  it('gives the provider the id token it read before the sign-out', async () => {
    renderSignOut()

    act(() => screen.getByText('Sign out').click())

    await vi.waitFor(() =>
      expect(sdk.manager.signoutRedirect).toHaveBeenCalledWith({
        id_token_hint: 'first-id-token',
      })
    )
  })

  it('does not store the renewed token after the sign-out', async () => {
    renderSignOut()
    const outcome = renewOidcSession('first-token')
    await vi.waitFor(() => expect(sdk.manager.signinSilent).toHaveBeenCalled())

    act(() => screen.getByText('Sign out').click())
    await vi.waitFor(() =>
      expect(sdk.manager.signoutRedirect).toHaveBeenCalled()
    )
    sdk.finishRenewal({ access_token: 'renewed-token', expires_at: 4102444800 })

    expect(await outcome).toEqual({ status: 'unavailable' })
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
  })
})
