/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { retrieveAll3Mock } = vi.hoisted(() => ({
  retrieveAll3Mock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  AccountNumberFormatApi: class {
    retrieveAll3 = retrieveAll3Mock
  },
}))

import AccountNumberPreferences from '../AccountNumberPreferences'

const PreferenceDetail = () => {
  const { id } = useParams()
  return <p>Preference detail {id}</p>
}

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/system/account-number-preferences']}>
      <Routes>
        <Route
          path="/system/account-number-preferences"
          element={<AccountNumberPreferences />}
        />
        <Route
          path="/system/account-number-preferences/:id"
          element={<PreferenceDetail />}
        />
      </Routes>
    </MemoryRouter>
  )

describe('AccountNumberPreferences', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('navigates using the preference id instead of accountType.id', async () => {
    retrieveAll3Mock.mockResolvedValue({
      data: [
        {
          id: 7,
          accountType: { id: 1, value: 'CLIENT' },
        },
        {
          id: 12,
          accountType: { id: 2, value: 'LOAN' },
        },
      ],
    })

    renderPage()

    fireEvent.click(await screen.findByText('CLIENT'))
    expect(await screen.findByText('Preference detail 7')).toBeTruthy()
  })

  it('does not navigate when a preference record lacks an id', async () => {
    retrieveAll3Mock.mockResolvedValue({
      data: [
        {
          accountType: { id: 3, value: 'SAVINGS' },
        },
      ],
    })

    renderPage()

    fireEvent.click(await screen.findByText('SAVINGS'))
    expect(screen.queryByText(/Preference detail/)).toBeNull()
  })
})
