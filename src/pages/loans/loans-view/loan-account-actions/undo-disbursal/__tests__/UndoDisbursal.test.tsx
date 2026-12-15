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
import { afterEach, describe, expect, it, vi } from 'vitest'

const stateTransitions = vi.hoisted(() => vi.fn())

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  LoansApi: class {
    stateTransitions = stateTransitions
  },
}))

import UndoDisbursal from '../UndoDisbursal'

const submit = async (last: boolean) => {
  stateTransitions.mockResolvedValue({ data: {} })
  render(
    <MemoryRouter initialEntries={['/groups/1/loans-accounts/7/actions/x']}>
      <Routes>
        <Route
          path="/groups/:groupId/loans-accounts/:loanId/actions/x"
          element={<UndoDisbursal last={last} />}
        />
      </Routes>
    </MemoryRouter>
  )
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: 'Wrong tranche' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
  await waitFor(() => expect(stateTransitions).toHaveBeenCalled())
}

describe('UndoDisbursal', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('undoes only the last tranche from Undo Last Disbursal', async () => {
    await submit(true)

    expect(screen.getByRole('heading', { name: 'Undo Last Disbursal' }))
    expect(stateTransitions).toHaveBeenCalledWith(
      7,
      { note: 'Wrong tranche' },
      'undolastdisbursal'
    )
  })

  it('undoes the whole disbursal from Undo Disbursal', async () => {
    await submit(false)

    expect(stateTransitions).toHaveBeenCalledWith(
      7,
      { note: 'Wrong tranche' },
      'undoDisbursal'
    )
  })
})
