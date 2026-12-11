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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { captureTarget } from '@/lib/http-client'
import {
  clearPendingVerification,
  setPendingVerification,
} from '@/lib/two-factor'
import authReducer from '@/pages/login/loginSlice'
import TwoFactorVerify from '@/pages/login/TwoFactorVerify'

const { fetchDeliveryMethods, requestOtp, validateOtp } = vi.hoisted(() => ({
  fetchDeliveryMethods: vi.fn(),
  requestOtp: vi.fn(),
  validateOtp: vi.fn(),
}))

vi.mock('@/lib/two-factor', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/two-factor')>()),
  fetchDeliveryMethods,
  requestOtp,
  validateOtp,
}))
vi.mock('@/lib/two-factor-sync', () => ({
  requestSharedTwoFactorToken: vi.fn().mockResolvedValue(false),
}))

const renderVerify = (state: unknown) =>
  render(
    <Provider store={configureStore({ reducer: { auth: authReducer } })}>
      <MemoryRouter initialEntries={[{ pathname: '/two-factor', state }]}>
        <Routes>
          <Route path="/two-factor" element={<TwoFactorVerify />} />
          <Route path="/home" element={<p>home page</p>} />
          <Route path="/clients" element={<p>clients page</p>} />
        </Routes>
      </MemoryRouter>
    </Provider>
  )

const enterCode = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Send code' }))
  fireEvent.change(await screen.findByLabelText('Verification code'), {
    target: { value: 'abc123' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Verify' }))
}

describe('TwoFactorVerify after a correct code at sign-in', () => {
  beforeEach(() => {
    setPendingVerification({
      username: 'mifos',
      authKey: 'a2V5',
      target: captureTarget(),
      rememberMe: false,
      reason: 'signIn',
      user: { userId: 5, username: 'mifos' },
    })
    fetchDeliveryMethods.mockResolvedValue([
      { name: 'email', target: 'mifos@example.com' },
    ])
    requestOtp.mockResolvedValue({
      deliveryMethod: { name: 'email', target: 'mifos@example.com' },
      tokenLiveTimeInSec: 300,
    })
    validateOtp.mockResolvedValue({
      token: 'tfa-token',
      validFrom: 0,
      validTo: Date.now() + 600000,
    })
  })

  afterEach(() => {
    cleanup()
    fetchDeliveryMethods.mockReset()
    requestOtp.mockReset()
    validateOtp.mockReset()
    clearPendingVerification()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('opens the page the user asked for before signing in', async () => {
    renderVerify({ from: '/clients?status=active' })

    await enterCode()

    expect(await screen.findByText('clients page')).toBeTruthy()
  })

  it('opens Home when no page was asked for', async () => {
    renderVerify(null)

    await enterCode()

    expect(await screen.findByText('home page')).toBeTruthy()
  })
})
