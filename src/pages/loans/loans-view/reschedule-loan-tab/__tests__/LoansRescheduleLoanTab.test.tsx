/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { useState } from 'react'
import {
  MemoryRouter,
  Outlet,
  Route,
  Routes,
  useNavigate,
} from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  retrieveAllRescheduleRequest: vi.fn(),
  updateLoanRescheduleRequest: vi.fn(),
  allowed: new Set<string>(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  RescheduleLoansApi: class {
    retrieveAllRescheduleRequest = api.retrieveAllRescheduleRequest
    updateLoanRescheduleRequest = api.updateLoanRescheduleRequest
  },
}))
vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({ can: (p?: string) => !p || api.allowed.has(p) }),
}))
vi.mock('@/lib/business-date', () => ({
  businessDateInputValue: () => Promise.resolve('2026-12-15'),
}))

import LoansRescheduleLoanTab from '../LoansRescheduleLoanTab'

const pending = (id: number) => ({
  id,
  rescheduleFromDate: [2027, 3, 5],
  rescheduleReasonCodeValue: { name: 'Client asked for more time' },
  statusEnum: {
    value: 'Submitted and pending approval',
    pendingApproval: true,
  },
})
const approved = {
  id: 1,
  rescheduleFromDate: [2026, 12, 26],
  rescheduleReasonCodeValue: { name: 'Client asked for more time' },
  statusEnum: { value: 'Approved', pendingApproval: false },
}

const reload = vi.fn()

/**
 * Holds the loan as LoansView does: after the link of loan 8 opens, loan 7
 * stays until "loan 8 loaded" gives the loan of the link.
 */
const LoanView = () => {
  const navigate = useNavigate()
  const [loan, setLoan] = useState({ id: 7 })
  return (
    <>
      <button
        onClick={() => navigate('/groups/1/loans-accounts/8/loan-reschedules')}
      >
        link to loan 8
      </button>
      <button onClick={() => setLoan({ id: 8 })}>loan 8 loaded</button>
      <Outlet context={{ loan, reload }} />
    </>
  )
}

const renderTab = async (requests?: unknown[]) => {
  if (requests)
    api.retrieveAllRescheduleRequest.mockResolvedValue({ data: requests })
  render(
    <MemoryRouter
      initialEntries={['/groups/1/loans-accounts/7/loan-reschedules']}
    >
      <Routes>
        <Route
          path="/groups/:groupId/loans-accounts/:loanId"
          element={<LoanView />}
        >
          <Route path="loan-reschedules" element={<LoansRescheduleLoanTab />} />
        </Route>
      </Routes>
    </MemoryRouter>
  )
  await waitFor(() =>
    expect(api.retrieveAllRescheduleRequest).toHaveBeenCalledWith(undefined, 7)
  )
}

const openLoan8 = () => {
  fireEvent.click(screen.getByText('link to loan 8'))
  fireEvent.click(screen.getByText('loan 8 loaded'))
}

describe('LoansRescheduleLoanTab', () => {
  beforeEach(() => {
    api.allowed = new Set(['APPROVE_RESCHEDULELOAN', 'REJECT_RESCHEDULELOAN'])
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it("lists the loan's requests, with Approve and Reject on a pending one", async () => {
    await renderTab([approved, pending(3)])

    expect(await screen.findByText('Approved')).toBeTruthy()
    expect(screen.getByText('Submitted and pending approval')).toBeTruthy()
    expect(
      screen.getAllByRole('button', { name: /^Approve request/ })
    ).toHaveLength(1)
    expect(
      screen.getByRole('button', { name: 'Approve request 3' })
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Reject request 3' })
    ).toBeTruthy()
  })

  it('approves on the business date after asking, then reloads the loan', async () => {
    api.updateLoanRescheduleRequest.mockResolvedValue({ data: {} })
    await renderTab([pending(3)])

    fireEvent.click(
      await screen.findByRole('button', { name: 'Approve request 3' })
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))

    await waitFor(() =>
      expect(api.updateLoanRescheduleRequest).toHaveBeenCalledWith(
        3,
        {
          approvedOnDate: '15 December 2026',
          dateFormat: 'dd MMMM yyyy',
          locale: 'en',
        },
        'approve'
      )
    )
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(api.retrieveAllRescheduleRequest).toHaveBeenCalledTimes(2)
  })

  it('reloads the loan without waiting for the request list', async () => {
    api.updateLoanRescheduleRequest.mockResolvedValue({ data: {} })
    await renderTab([pending(3)])
    fireEvent.click(
      await screen.findByRole('button', { name: 'Approve request 3' })
    )
    api.retrieveAllRescheduleRequest.mockReturnValue(new Promise(() => {}))

    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))

    await waitFor(() => expect(reload).toHaveBeenCalled())
  })

  it('rejects on the business date and leaves the loan as it is', async () => {
    api.updateLoanRescheduleRequest.mockResolvedValue({ data: {} })
    await renderTab([pending(4)])

    fireEvent.click(
      await screen.findByRole('button', { name: 'Reject request 4' })
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Reject' }))

    await waitFor(() =>
      expect(api.updateLoanRescheduleRequest).toHaveBeenCalledWith(
        4,
        {
          rejectedOnDate: '15 December 2026',
          dateFormat: 'dd MMMM yyyy',
          locale: 'en',
        },
        'reject'
      )
    )
    await waitFor(() =>
      expect(api.retrieveAllRescheduleRequest).toHaveBeenCalledTimes(2)
    )
    expect(reload).not.toHaveBeenCalled()
  })

  it('keeps the dialog open with the reason Fineract gives', async () => {
    api.updateLoanRescheduleRequest.mockRejectedValue({
      response: {
        data: {
          errors: [{ defaultUserMessage: 'Request was already approved' }],
        },
      },
    })
    await renderTab([pending(3)])

    fireEvent.click(
      await screen.findByRole('button', { name: 'Approve request 3' })
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))

    expect(await screen.findByText('Request was already approved')).toBeTruthy()
    expect(screen.getByRole('alertdialog')).toBeTruthy()
  })

  it('gives the focus back to the button that opened the dialog', async () => {
    await renderTab([pending(3)])
    const approve = await screen.findByRole('button', {
      name: 'Approve request 3',
    })

    fireEvent.click(approve)
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(document.activeElement).toBe(approve))
  })

  it('offers no decision to a user without the permissions', async () => {
    api.allowed = new Set()
    await renderTab([pending(3)])

    expect(
      await screen.findByText('Submitted and pending approval')
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: /request 3/ })).toBeNull()
  })

  it('keeps the next loan list when the loan before answers late', async () => {
    let answer: (value: unknown) => void = () => {}
    api.retrieveAllRescheduleRequest.mockImplementation(
      (_: unknown, loanId: number) =>
        loanId === 7
          ? new Promise(resolve => {
              answer = resolve
            })
          : Promise.resolve({ data: [pending(9)] })
    )
    await renderTab()

    openLoan8()
    await screen.findByRole('button', { name: 'Approve request 9' })
    await act(async () => answer({ data: [pending(3)] }))

    expect(
      screen.getByRole('button', { name: 'Approve request 9' })
    ).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Approve request 3' })
    ).toBeNull()
  })

  it('offers no rows of the loan before while the next list loads', async () => {
    await renderTab([pending(3)])
    await screen.findByRole('button', { name: 'Approve request 3' })
    api.retrieveAllRescheduleRequest.mockReturnValue(new Promise(() => {}))

    openLoan8()

    await waitFor(() =>
      expect(api.retrieveAllRescheduleRequest).toHaveBeenCalledWith(
        undefined,
        8
      )
    )
    expect(
      screen.queryByRole('button', { name: 'Approve request 3' })
    ).toBeNull()
    expect(screen.getByText('Loading...')).toBeTruthy()
  })

  it('offers no rows of the loan before under the link of the next loan', async () => {
    await renderTab([pending(3)])
    await screen.findByRole('button', { name: 'Approve request 3' })

    fireEvent.click(screen.getByText('link to loan 8'))

    expect(
      screen.queryByRole('button', { name: 'Approve request 3' })
    ).toBeNull()
    expect(screen.getByText('Loading...')).toBeTruthy()
  })

  it('does not keep a decision picked on the loan before', async () => {
    api.retrieveAllRescheduleRequest.mockImplementation(
      (_: unknown, loanId: number) =>
        Promise.resolve({ data: [pending(loanId === 7 ? 3 : 9)] })
    )
    await renderTab()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Approve request 3' })
    )
    await screen.findByRole('alertdialog')

    openLoan8()

    // the cell with the id of loan 8's request
    await screen.findByText('9')
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('says so when the loan has no requests', async () => {
    await renderTab([])

    expect(
      await screen.findByText('This loan has no reschedule requests.')
    ).toBeTruthy()
  })
})
