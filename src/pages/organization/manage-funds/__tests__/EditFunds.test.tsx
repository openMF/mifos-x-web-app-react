/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { retrieveMock, updateMock } = vi.hoisted(() => ({
  retrieveMock: vi.fn(),
  updateMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  FundsApi: class {
    retrieveFund = retrieveMock
    updateFund = updateMock
  },
}))

import EditFunds from '../EditFunds'

/** Opens the fund, types the External Id and submits */
const submitExternalId = async (value: string) => {
  render(
    <MemoryRouter initialEntries={['/organization/manage-funds/7/edit']}>
      <Routes>
        <Route
          path="/organization/manage-funds/:id/edit"
          element={<EditFunds />}
        />
        <Route
          path="/organization/manage-funds"
          element={<div>Fund list</div>}
        />
      </Routes>
    </MemoryRouter>
  )
  const externalId = await screen.findByDisplayValue('RF-1')
  fireEvent.change(externalId, { target: { value } })
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
  await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1))
}

describe('EditFunds external id', () => {
  beforeEach(() => {
    retrieveMock.mockResolvedValue({
      data: { id: 7, name: 'Rural Fund', externalId: 'RF-1' },
    })
    updateMock.mockResolvedValue({ data: {} })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it.each([
    ['an emptied value as an empty string', '', ''],
    ['only spaces as an empty string', '   ', ''],
    ['a new value without the spaces around it', ' RF-2 ', 'RF-2'],
    ['an unchanged value as it is', 'RF-1', 'RF-1'],
  ])('sends %s', async (_case, typed, sent) => {
    await submitExternalId(typed)

    expect(updateMock).toHaveBeenCalledWith(7, {
      name: 'Rural Fund',
      externalId: sent,
    })
    expect(await screen.findByText('Fund list')).toBeTruthy()
  })
})
