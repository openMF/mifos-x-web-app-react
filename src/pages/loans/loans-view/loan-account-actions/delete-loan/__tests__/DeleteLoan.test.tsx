/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { retrieveLoanMock, deleteLoanApplicationMock } = vi.hoisted(() => ({
  retrieveLoanMock: vi.fn(),
  deleteLoanApplicationMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  DataTablesApi: class {},
  LoansApi: class {
    retrieveLoan = retrieveLoanMock
    deleteLoanApplication = deleteLoanApplicationMock
  },
}))

import DeleteLoan from '../DeleteLoan'

const CLIENT_PATH = '/clients/7/loans-accounts/150/actions/Delete'
const GROUP_PATH = '/groups/3/loans-accounts/150/actions/Delete'

const renderPage = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Link to="/clients/7/loans-accounts/151/actions/Delete">Other loan</Link>
      <Routes>
        <Route
          path="/clients/:clientId/loans-accounts/:loanId/actions/Delete"
          element={<DeleteLoan />}
        />
        <Route
          path="/groups/:groupId/loans-accounts/:loanId/actions/Delete"
          element={<DeleteLoan />}
        />
        <Route path="/clients/7/general" element={<div>Client page</div>} />
        <Route path="/groups/3/general" element={<div>Group page</div>} />
      </Routes>
    </MemoryRouter>
  )

describe('DeleteLoan', () => {
  afterEach(() => {
    cleanup()
    retrieveLoanMock.mockReset()
    deleteLoanApplicationMock.mockReset()
  })

  it('deletes the loan and goes back to the client page', async () => {
    retrieveLoanMock.mockResolvedValue({
      data: { id: 150, accountNo: '000000150', clientId: 7 },
    })
    deleteLoanApplicationMock.mockResolvedValue({ data: {} })
    renderPage(CLIENT_PATH)

    // the account number shows once the loan is loaded
    await screen.findByText(/000000150/)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('Client page')).toBeTruthy()
    expect(deleteLoanApplicationMock).toHaveBeenCalledWith(150)
  })

  it('goes back to the group page for a JLG loan opened from the group', async () => {
    // a JLG loan has both a client and a group
    retrieveLoanMock.mockResolvedValue({
      data: { id: 150, accountNo: '000000150', clientId: 7, group: { id: 3 } },
    })
    deleteLoanApplicationMock.mockResolvedValue({ data: {} })
    renderPage(GROUP_PATH)

    await screen.findByText(/000000150/)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('Group page')).toBeTruthy()
  })

  it('still deletes when the loan could not be loaded', async () => {
    retrieveLoanMock.mockRejectedValue(new Error('network error'))
    deleteLoanApplicationMock.mockResolvedValue({ data: {} })
    renderPage(GROUP_PATH)

    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('Group page')).toBeTruthy()
    expect(deleteLoanApplicationMock).toHaveBeenCalledWith(150)
  })

  it('does not show the old account number after moving to another loan', async () => {
    retrieveLoanMock.mockImplementation((id: number) =>
      id === 150
        ? Promise.resolve({ data: { id: 150, accountNo: '000000150' } })
        : Promise.reject(new Error('not found'))
    )
    renderPage(CLIENT_PATH)
    await screen.findByText(/000000150/)

    fireEvent.click(screen.getByText('Other loan'))

    expect(await screen.findByText('Could not load the loan.')).toBeTruthy()
    expect(screen.queryByText(/000000150/)).toBeNull()
  })

  it('shows the error from Fineract and stays on the page', async () => {
    retrieveLoanMock.mockResolvedValue({
      data: { id: 150, accountNo: '000000150', clientId: 7 },
    })
    deleteLoanApplicationMock.mockRejectedValue({
      response: {
        data: {
          errors: [
            { defaultUserMessage: 'Only a pending loan can be deleted.' },
          ],
        },
      },
    })
    renderPage(CLIENT_PATH)

    await screen.findByText(/000000150/)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))

    expect(
      await screen.findByText('Only a pending loan can be deleted.')
    ).toBeTruthy()
    expect(screen.queryByText('Client page')).toBeNull()
  })
})
