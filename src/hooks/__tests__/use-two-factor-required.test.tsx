/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  clearAuthSession,
  commitPasswordSession,
  subscribeAuthSession,
} from '@/lib/http-client'
import { useTwoFactorRequired } from '@/hooks/use-two-factor-required'

const Harness = () => {
  useTwoFactorRequired()
  return null
}

afterEach(() => {
  clearAuthSession()
  localStorage.clear()
  sessionStorage.clear()
})

describe('useTwoFactorRequired', () => {
  it('notifies once on setup when a required two-factor token already expired, and ignores sessions without two-factor', () => {
    const notifications = vi.fn()
    const unsubscribe = subscribeAuthSession(notifications)

    try {
      commitPasswordSession({
        authKey: btoa('alice:synthetic-pass'),
        target: { server: 'https://localhost:8443', tenant: 'default' },
      })
      notifications.mockClear()

      const plain = render(
        <MemoryRouter>
          <Harness />
        </MemoryRouter>
      )
      expect(notifications).not.toHaveBeenCalled()
      plain.unmount()

      commitPasswordSession({
        authKey: btoa('bob:synthetic-pass'),
        target: { server: 'https://localhost:8443', tenant: 'default' },
        twoFactor: {
          token: 'expired-tfa',
          validTo: Date.now() - 1000,
          rememberMe: false,
        },
      })
      notifications.mockClear()

      render(
        <MemoryRouter>
          <Harness />
        </MemoryRouter>
      )
      expect(notifications).toHaveBeenCalledTimes(1)
    } finally {
      unsubscribe()
    }
  })
})
