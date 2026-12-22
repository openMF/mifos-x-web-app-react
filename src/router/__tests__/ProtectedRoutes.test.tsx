/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { session } = vi.hoisted(() => ({ session: { open: false } }))

vi.mock('@/lib/http-client', () => ({
  hasSession: () => session.open,
  needsTwoFactorVerification: () => false,
}))
vi.mock('@/hooks/use-password-expiry', () => ({ usePasswordExpiry: vi.fn() }))
vi.mock('@/hooks/use-two-factor-required', () => ({
  useTwoFactorRequired: vi.fn(),
}))
vi.mock('@/hooks/use-session-sync', () => ({ useSessionSync: vi.fn() }))

import ProtectedRoutes from '../ProtectedRoutes'

const LoginPage = () => {
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  return <p>login page, from {from ?? 'nowhere'}</p>
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedRoutes />}>
          <Route path="/clients" element={<p>clients page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  )

describe('ProtectedRoutes', () => {
  afterEach(() => {
    cleanup()
    session.open = false
  })

  it('sends a signed-out user to sign in with the page they asked for', () => {
    renderAt('/clients?status=active')

    expect(
      screen.getByText('login page, from /clients?status=active')
    ).toBeTruthy()
  })

  it('keeps the query and the fragment of the page they asked for', () => {
    renderAt('/clients?status=active&page=2#notes')

    expect(
      screen.getByText('login page, from /clients?status=active&page=2#notes')
    ).toBeTruthy()
  })

  it('shows the page when there is a session', () => {
    session.open = true
    renderAt('/clients')

    expect(screen.getByText('clients page')).toBeTruthy()
  })
})
