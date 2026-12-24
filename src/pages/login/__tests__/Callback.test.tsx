/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { getAuthToken, setBasicToken } from '@/lib/http-client'
import { getStoredUserDetails } from '@/lib/user-details'
import Callback from '../Callback'

vi.mock('react-oidc-context', () => ({
  useAuth: () => ({ isAuthenticated: true, user: { access_token: 'oidc' } }),
}))
vi.mock('@/lib/oidc-config', () => ({
  isOidcUsable: () => true,
  isSilentRenewFrame: () => false,
}))
vi.mock('@/lib/oidc-session', () => ({ markOidcSessionEstablished: vi.fn() }))
vi.mock('@/app/hook', () => ({ useAppDispatch: () => vi.fn() }))
vi.mock('@/lib/axios', () => ({
  default: {
    get: async () => ({ data: { userId: 2, permissions: ['READ_CLIENT'] } }),
  },
}))

afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

it('keeps OIDC permissions after replacing a session-only password sign-in', async () => {
  setBasicToken('previous', false)
  render(
    <MemoryRouter>
      <Callback />
    </MemoryRouter>
  )
  await waitFor(() => expect(getAuthToken()).toBeNull())
  sessionStorage.clear()
  expect(getStoredUserDetails()).toMatchObject({
    userId: 2,
    permissions: ['READ_CLIENT'],
  })
})
