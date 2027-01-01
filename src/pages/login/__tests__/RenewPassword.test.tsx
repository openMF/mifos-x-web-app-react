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
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { captureTarget } from '@/lib/http-client'
import { clearPendingVerification } from '@/lib/two-factor'
import authReducer from '@/pages/login/loginSlice'
import RenewPassword from '@/pages/login/RenewPassword'

const { loginFineract, getPendingRenewal, changeOwnPassword } = vi.hoisted(
  () => ({
    loginFineract: vi.fn(),
    getPendingRenewal: vi.fn(),
    changeOwnPassword: vi.fn(),
  })
)

vi.mock('@/pages/login/loginApi', () => ({ loginFineract }))
vi.mock('@/lib/password-renewal', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/password-renewal')>()),
  getPendingRenewal,
  changeOwnPassword,
}))

const StateStub = ({ label }: { label: string }) => (
  <>
    <p>{label}</p>
    <p data-testid="state">{JSON.stringify(useLocation().state)}</p>
  </>
)

const renderRenewPassword = (state: unknown) =>
  render(
    <Provider store={configureStore({ reducer: { auth: authReducer } })}>
      <MemoryRouter initialEntries={[{ pathname: '/renew-password', state }]}>
        <Routes>
          <Route path="/renew-password" element={<RenewPassword />} />
          <Route path="/home" element={<p>home page</p>} />
          <Route path="/clients" element={<p>clients page</p>} />
          <Route path="/login" element={<StateStub label="login page" />} />
          <Route
            path="/two-factor"
            element={<StateStub label="two-factor page" />}
          />
        </Routes>
      </MemoryRouter>
    </Provider>
  )

const saveNewPassword = () => {
  fireEvent.change(screen.getByLabelText('New password'), {
    target: { value: 'Renew#2026Mifo' },
  })
  fireEvent.change(screen.getByLabelText('Repeat new password'), {
    target: { value: 'Renew#2026Mifo' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
}

describe('RenewPassword after the new password is saved', () => {
  beforeEach(() => {
    getPendingRenewal.mockReturnValue({
      userId: 5,
      username: 'mifos',
      authKey: 'a2V5',
      reason: 'signIn',
      ...captureTarget(),
    })
    changeOwnPassword.mockResolvedValue(undefined)
  })

  afterEach(() => {
    cleanup()
    loginFineract.mockReset()
    getPendingRenewal.mockReset()
    changeOwnPassword.mockReset()
    clearPendingVerification()
    localStorage.clear()
  })

  it('opens the page the user asked for before signing in', async () => {
    loginFineract.mockResolvedValue({ userId: 5, username: 'mifos' })
    renderRenewPassword({ from: '/clients?status=active' })

    saveNewPassword()

    expect(await screen.findByText('clients page')).toBeTruthy()
  })

  it('opens Home when no page was asked for', async () => {
    loginFineract.mockResolvedValue({ userId: 5, username: 'mifos' })
    renderRenewPassword(null)

    saveNewPassword()

    expect(await screen.findByText('home page')).toBeTruthy()
  })

  it('passes the requested page on to the one-time code page', async () => {
    loginFineract.mockResolvedValue({
      isTwoFactorAuthenticationRequired: true,
    })
    renderRenewPassword({ from: '/clients?status=active' })

    saveNewPassword()

    expect(await screen.findByText('two-factor page')).toBeTruthy()
    expect(JSON.parse(screen.getByTestId('state').textContent ?? '')).toEqual({
      from: '/clients?status=active',
    })
  })
})

describe('RenewPassword going back to sign in', () => {
  afterEach(() => {
    cleanup()
    getPendingRenewal.mockReset()
    clearPendingVerification()
    localStorage.clear()
  })

  it('keeps the requested page when the page is reloaded mid-renewal', () => {
    getPendingRenewal.mockReturnValue(null)
    renderRenewPassword({ from: '/clients?status=active#notes' })

    expect(screen.getByText('login page')).toBeTruthy()
    expect(JSON.parse(screen.getByTestId('state').textContent ?? '')).toEqual({
      from: '/clients?status=active#notes',
    })
  })

  it('keeps the requested page when the user goes back to sign in', () => {
    getPendingRenewal.mockReturnValue({
      userId: 5,
      username: 'mifos',
      authKey: 'a2V5',
      reason: 'signIn',
      ...captureTarget(),
    })
    renderRenewPassword({ from: '/clients?status=active#notes' })

    fireEvent.click(screen.getByRole('button', { name: 'Back to sign in' }))

    expect(screen.getByText('login page')).toBeTruthy()
    expect(JSON.parse(screen.getByTestId('state').textContent ?? '')).toEqual({
      from: '/clients?status=active#notes',
    })
  })
})
