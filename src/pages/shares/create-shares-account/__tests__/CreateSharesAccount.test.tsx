/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ShareAccountApi: class {
    template7 = vi.fn().mockResolvedValue({ data: {} })
    createAccount = vi.fn()
  },
  ClientApi: class {
    retrieveAssociatedAccounts = vi.fn().mockResolvedValue({ data: {} })
  },
}))

import CreateSharesAccount from '../CreateSharesAccount'

describe('CreateSharesAccount', () => {
  const originalTz = process.env.TZ

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    process.env.TZ = originalTz
  })

  it('defaults the submitted date to the local date, not the UTC date', async () => {
    // 01:30 on 29 November in India is still 28 November in UTC.
    process.env.TZ = 'Asia/Kolkata'
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-28T20:00:00Z'))

    render(
      <MemoryRouter initialEntries={['/clients/1/shares-accounts/create']}>
        <Routes>
          <Route
            path="/clients/:id/shares-accounts/create"
            element={<CreateSharesAccount />}
          />
        </Routes>
      </MemoryRouter>
    )

    expect(await screen.findByDisplayValue('2026-11-29')).toBeTruthy()
  })
})
