/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'

const { retrieveLoan, retrieveTransaction, adjustLoanTransaction } = vi.hoisted(
  () => ({
    retrieveLoan: vi.fn(),
    retrieveTransaction: vi.fn(),
    adjustLoanTransaction: vi.fn(),
  })
)

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  LoansApi: class {
    retrieveLoan = retrieveLoan
  },
  LoanTransactionsApi: class {
    retrieveTransaction = retrieveTransaction
    adjustLoanTransaction = adjustLoanTransaction
  },
}))

vi.mock('@/components/custom/breadcrumbs/accountBreadcrumbs', () => ({
  useAccountBreadcrumbs: () => [{ label: 'Home', href: '/home' }],
}))

const { permissions } = vi.hoisted(() => ({
  permissions: { current: ['ALL_FUNCTIONS'] },
}))

vi.mock('@/app/hook', () => ({
  useAppSelector: (select: (state: unknown) => unknown) =>
    select({ auth: { user: { permissions: permissions.current } } }),
}))

import LoansTransactions from '../LoansTransactions'
import ViewLoanTransaction from '../ViewLoanTransaction'

describe('Loan transactions and detail view', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    permissions.current = ['ALL_FUNCTIONS']
  })

  afterEach(() => {
    cleanup()
  })

  it('navigates from LoansTransactions View button to ViewLoanTransaction', async () => {
    retrieveLoan.mockResolvedValue({
      data: {
        currency: { code: 'USD' },
        officeName: 'Head Office',
        transactions: [
          {
            id: 42,
            date: [2026, 6, 15],
            type: { id: 2, value: 'Repayment', repayment: true },
            amount: 120.5,
            principalPortion: 100,
            interestPortion: 20.5,
            feeChargesPortion: 0,
            penaltyChargesPortion: 0,
            outstandingLoanBalance: 880,
          },
        ],
      },
    })

    retrieveTransaction.mockResolvedValue({
      data: {
        id: 42,
        type: { id: 2, value: 'Repayment', repayment: true },
        date: [2026, 6, 15],
        currency: { code: 'USD', displayLabel: 'US Dollar ($)' },
        amount: 120.5,
        principalPortion: 100,
        interestPortion: 20.5,
        feeChargesPortion: 0,
        penaltyChargesPortion: 0,
        overpaymentPortion: 0,
        unrecognizedIncomePortion: 0,
        outstandingLoanBalance: 880,
        manuallyReversed: false,
        paymentDetailData: {
          paymentType: { name: 'Bank Transfer' },
          receiptNumber: 'RCPT-009',
        },
      },
    })

    render(
      <MemoryRouter
        initialEntries={['/groups/1/loans-accounts/5/transactions']}
      >
        <Routes>
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/transactions"
            element={<LoansTransactions />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/transactions/:transactionId"
            element={<ViewLoanTransaction />}
          />
        </Routes>
      </MemoryRouter>
    )

    const viewButton = (await screen.findByRole('button', {
      name: 'View',
    })) as HTMLButtonElement
    expect(viewButton.disabled).toBe(false)
    fireEvent.click(viewButton)

    expect(await screen.findByText('Transaction #42')).toBeTruthy()
    expect(screen.getByText('Completed')).toBeTruthy()
    expect(screen.getByText('Bank Transfer')).toBeTruthy()
    expect(screen.getByText('RCPT-009')).toBeTruthy()
    expect(retrieveTransaction).toHaveBeenCalledWith(5, 42)
  })

  it('undoes an active transaction after confirmation', async () => {
    retrieveTransaction.mockResolvedValue({
      data: {
        id: 77,
        type: { id: 2, value: 'Repayment', repayment: true },
        date: [2026, 6, 15],
        currency: { code: 'USD' },
        amount: 50,
        manuallyReversed: false,
      },
    })
    adjustLoanTransaction.mockResolvedValue({ data: { resourceId: 77 } })
    retrieveLoan.mockResolvedValue({
      data: { currency: { code: 'USD' }, transactions: [] },
    })

    render(
      <MemoryRouter
        initialEntries={['/groups/1/loans-accounts/5/transactions/77']}
      >
        <Routes>
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/transactions"
            element={<div>Transactions List</div>}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/transactions/:transactionId"
            element={<ViewLoanTransaction />}
          />
        </Routes>
      </MemoryRouter>
    )

    await screen.findByText('Transaction #77')
    fireEvent.click(
      await screen.findByRole('button', { name: 'Undo Transaction' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => {
      expect(adjustLoanTransaction).toHaveBeenCalledWith(5, 77, {
        transactionAmount: 0,
        transactionDate: '15 June 2026',
        dateFormat: 'dd MMMM yyyy',
        locale: 'en',
      })
    })
    expect(await screen.findByText('Transactions List')).toBeTruthy()
  })

  it('does not make up a date when the transaction has none', async () => {
    retrieveTransaction.mockResolvedValue({
      data: {
        id: 79,
        type: { id: 2, value: 'Repayment', repayment: true },
        currency: { code: 'USD' },
        amount: 50,
        manuallyReversed: false,
      },
    })
    adjustLoanTransaction.mockRejectedValue(new Error('Bad request'))

    render(
      <MemoryRouter
        initialEntries={['/groups/1/loans-accounts/5/transactions/79']}
      >
        <Routes>
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/transactions/:transactionId"
            element={<ViewLoanTransaction />}
          />
        </Routes>
      </MemoryRouter>
    )

    fireEvent.click(
      await screen.findByRole('button', { name: 'Undo Transaction' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await screen.findByText('Failed to undo transaction.')
    expect(
      adjustLoanTransaction.mock.calls[0][2].transactionDate
    ).toBeUndefined()
  })

  // A client's loan has no account view route, so the client page is the
  // nearest registered page; any other path shows Not Found
  const renderClientTransaction = () => {
    retrieveTransaction.mockResolvedValue({
      data: {
        id: 78,
        type: { id: 2, value: 'Repayment', repayment: true },
        date: [2026, 6, 15],
        currency: { code: 'USD' },
        amount: 50,
        manuallyReversed: false,
      },
    })

    render(
      <MemoryRouter
        initialEntries={['/clients/2/loans-accounts/9/transactions/78']}
      >
        <Routes>
          <Route path="/clients/:id/general" element={<div>Client 2</div>} />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/transactions/:transactionId"
            element={<ViewLoanTransaction />}
          />
          <Route path="*" element={<div>Not Found</div>} />
        </Routes>
      </MemoryRouter>
    )
  }

  it("goes back to the client page from a client's loan transaction", async () => {
    renderClientTransaction()

    await screen.findByText('Completed')
    fireEvent.click(
      screen.getByRole('button', { name: 'Back to Transactions' })
    )

    expect(await screen.findByText('Client 2')).toBeTruthy()
  })

  it("goes to the client page after undoing a client's loan transaction", async () => {
    adjustLoanTransaction.mockResolvedValue({ data: { resourceId: 78 } })
    renderClientTransaction()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Undo Transaction' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    expect(await screen.findByText('Client 2')).toBeTruthy()
  })

  it.each([
    { granted: ['READ_LOAN', 'ADJUST_LOAN'], visible: true },
    { granted: ['READ_LOAN'], visible: false },
  ])(
    'shows Undo Transaction only with ADJUST_LOAN ($granted)',
    async ({ granted, visible }) => {
      permissions.current = granted
      renderClientTransaction()

      await screen.findByText('Completed')
      expect(
        screen.queryByRole('button', { name: 'Undo Transaction' }) !== null
      ).toBe(visible)
    }
  )

  it('hides Undo Transaction when already reversed and shows Reversed badge', async () => {
    retrieveTransaction.mockResolvedValue({
      data: {
        id: 88,
        type: { id: 2, value: 'Repayment', repayment: true },
        date: [2026, 6, 10],
        currency: { code: 'USD' },
        amount: 50,
        manuallyReversed: true,
        reversedOnDate: [2026, 6, 11],
      },
    })

    render(
      <MemoryRouter
        initialEntries={['/clients/2/loans-accounts/9/transactions/88']}
      >
        <Routes>
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/transactions/:transactionId"
            element={<ViewLoanTransaction />}
          />
        </Routes>
      </MemoryRouter>
    )

    await screen.findByText('Transaction #88')
    expect(screen.getByText('Reversed')).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Undo Transaction' })
    ).toBeNull()
  })

  it('treats automatically reversed transactions (reversedOnDate set, manuallyReversed false) as Reversed', async () => {
    retrieveTransaction.mockResolvedValue({
      data: {
        id: 89,
        type: { id: 2, value: 'Repayment', repayment: true },
        date: [2026, 6, 10],
        currency: { code: 'USD' },
        amount: 50,
        manuallyReversed: false,
        reversedOnDate: [2026, 6, 11],
      },
    })

    render(
      <MemoryRouter
        initialEntries={['/groups/1/loans-accounts/5/transactions/89']}
      >
        <Routes>
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/transactions/:transactionId"
            element={<ViewLoanTransaction />}
          />
        </Routes>
      </MemoryRouter>
    )

    await screen.findByText('Transaction #89')
    expect(screen.getByText('Reversed')).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Undo Transaction' })
    ).toBeNull()
  })

  it('hides Undo Transaction for disbursement transactions', async () => {
    retrieveTransaction.mockResolvedValue({
      data: {
        id: 90,
        type: { id: 1, value: 'Disbursement', disbursement: true },
        date: [2026, 6, 10],
        currency: { code: 'USD' },
        amount: 1000,
        manuallyReversed: false,
      },
    })

    render(
      <MemoryRouter
        initialEntries={['/groups/1/loans-accounts/5/transactions/90']}
      >
        <Routes>
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/transactions/:transactionId"
            element={<ViewLoanTransaction />}
          />
        </Routes>
      </MemoryRouter>
    )

    await screen.findByText('Transaction #90')
    expect(screen.getByText('Completed')).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Undo Transaction' })
    ).toBeNull()
  })

  it('closes the undo dialog and displays an error when undo fails', async () => {
    retrieveTransaction.mockResolvedValue({
      data: {
        id: 91,
        type: { id: 2, value: 'Repayment', repayment: true },
        date: [2026, 6, 15],
        currency: { code: 'USD' },
        amount: 50,
        manuallyReversed: false,
      },
    })
    adjustLoanTransaction.mockRejectedValue(new Error('Network error'))

    render(
      <MemoryRouter
        initialEntries={['/groups/1/loans-accounts/5/transactions/91']}
      >
        <Routes>
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/transactions/:transactionId"
            element={<ViewLoanTransaction />}
          />
        </Routes>
      </MemoryRouter>
    )

    await screen.findByText('Transaction #91')
    fireEvent.click(
      await screen.findByRole('button', { name: 'Undo Transaction' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    expect(await screen.findByText('Failed to undo transaction.')).toBeTruthy()
    expect(screen.queryByText('Confirm')).toBeNull()
  })

  it.each([
    { label: 'Write-Off', type: { id: 6, value: 'Write-Off', writeOff: true } },
    { label: 'Interest Posting', type: { id: 3, value: 'Interest Posting' } },
    { label: 'Interest Refund', type: { id: 33, value: 'Interest Refund' } },
    { label: 'Charge-Off', type: { id: 27, value: 'Charge-Off' } },
    { label: 'Re-age', type: { id: 42, value: 'Re-age', reAge: true } },
  ])(
    'hides Undo Transaction for non-adjustable type $label',
    async ({ type }) => {
      retrieveTransaction.mockResolvedValue({
        data: {
          id: 92,
          type,
          date: [2026, 6, 10],
          currency: { code: 'USD' },
          amount: 100,
          manuallyReversed: false,
        },
      })

      render(
        <MemoryRouter
          initialEntries={['/groups/1/loans-accounts/5/transactions/92']}
        >
          <Routes>
            <Route
              path="/groups/:groupId/loans-accounts/:loanId/transactions/:transactionId"
              element={<ViewLoanTransaction />}
            />
          </Routes>
        </MemoryRouter>
      )

      await screen.findByText('Completed')
      expect(
        screen.queryByRole('button', { name: 'Undo Transaction' })
      ).toBeNull()
    }
  )

  it('hides Undo Transaction when linked to a chargeback', async () => {
    retrieveTransaction.mockResolvedValue({
      data: {
        id: 93,
        type: { id: 2, value: 'Repayment', repayment: true },
        date: [2026, 6, 10],
        currency: { code: 'USD' },
        amount: 100,
        manuallyReversed: false,
        transactionRelations: [{ relationType: 'CHARGEBACK' }],
      },
    })

    render(
      <MemoryRouter
        initialEntries={['/groups/1/loans-accounts/5/transactions/93']}
      >
        <Routes>
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/transactions/:transactionId"
            element={<ViewLoanTransaction />}
          />
        </Routes>
      </MemoryRouter>
    )

    await screen.findByText('Completed')
    expect(
      screen.queryByRole('button', { name: 'Undo Transaction' })
    ).toBeNull()
  })

  it.each([
    {
      label: 'Waive Interest',
      type: { id: 4, value: 'Waive Interest', waiveInterest: true },
    },
    { label: 'Accrual', type: { id: 10, value: 'Accrual' } },
    { label: 'Goodwill Credit', type: { id: 23, value: 'Goodwill Credit' } },
  ])('shows Undo Transaction for adjustable type $label', async ({ type }) => {
    retrieveTransaction.mockResolvedValue({
      data: {
        id: 94,
        type,
        date: [2026, 6, 10],
        currency: { code: 'USD' },
        amount: 50,
        manuallyReversed: false,
      },
    })

    render(
      <MemoryRouter
        initialEntries={['/groups/1/loans-accounts/5/transactions/94']}
      >
        <Routes>
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/transactions/:transactionId"
            element={<ViewLoanTransaction />}
          />
        </Routes>
      </MemoryRouter>
    )

    expect(
      await screen.findByRole('button', { name: 'Undo Transaction' })
    ).toBeTruthy()
  })

  it.each([
    { schedule: 'PROGRESSIVE', visible: true },
    { schedule: 'CUMULATIVE', visible: false },
  ])(
    'shows Undo Transaction for a chargeback only on a progressive loan ($schedule)',
    async ({ schedule, visible }) => {
      retrieveTransaction.mockResolvedValue({
        data: {
          id: 95,
          type: { id: 25, value: 'Chargeback', chargeback: true },
          date: [2026, 6, 10],
          currency: { code: 'USD' },
          amount: 40,
          manuallyReversed: false,
        },
      })
      retrieveLoan.mockResolvedValue({
        data: { id: 5, loanScheduleType: { id: 1, code: schedule } },
      })

      render(
        <MemoryRouter
          initialEntries={['/groups/1/loans-accounts/5/transactions/95']}
        >
          <Routes>
            <Route
              path="/groups/:groupId/loans-accounts/:loanId/transactions/:transactionId"
              element={<ViewLoanTransaction />}
            />
          </Routes>
        </MemoryRouter>
      )

      await screen.findByText('Completed')
      await waitFor(() => expect(retrieveLoan).toHaveBeenCalledWith(5))
      if (visible) {
        expect(
          await screen.findByRole('button', { name: 'Undo Transaction' })
        ).toBeTruthy()
      } else {
        expect(
          screen.queryByRole('button', { name: 'Undo Transaction' })
        ).toBeNull()
      }
    }
  )

  it('hides Undo Transaction for a chargeback when the loan cannot be loaded', async () => {
    retrieveTransaction.mockResolvedValue({
      data: {
        id: 96,
        type: { id: 25, value: 'Chargeback', chargeback: true },
        date: [2026, 6, 10],
        currency: { code: 'USD' },
        amount: 40,
        manuallyReversed: false,
      },
    })
    retrieveLoan.mockRejectedValue(new Error('Network error'))

    render(
      <MemoryRouter
        initialEntries={['/groups/1/loans-accounts/5/transactions/96']}
      >
        <Routes>
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/transactions/:transactionId"
            element={<ViewLoanTransaction />}
          />
        </Routes>
      </MemoryRouter>
    )

    await screen.findByText('Completed')
    await waitFor(() => expect(retrieveLoan).toHaveBeenCalled())
    expect(
      screen.queryByRole('button', { name: 'Undo Transaction' })
    ).toBeNull()
  })
})
