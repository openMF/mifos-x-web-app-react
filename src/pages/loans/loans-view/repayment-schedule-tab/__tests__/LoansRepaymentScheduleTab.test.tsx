/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { formatDate } from '@/lib/date-utils'

const { retrieveLoan } = vi.hoisted(() => ({
  retrieveLoan: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  LoansApi: class {
    retrieveLoan = retrieveLoan
  },
}))

import LoansRepaymentScheduleTab from '../LoansRepaymentScheduleTab'

describe('LoansRepaymentScheduleTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('requests the repaymentSchedule association and renders array dates and period totals', async () => {
    retrieveLoan.mockResolvedValue({
      data: {
        currency: { code: 'USD' },
        principal: 2000,
        timeline: {
          actualDisbursementDate: [2026, 11, 30],
        },
        repaymentSchedule: {
          totalPrincipalDisbursed: 2000,
          periods: [
            {
              period: 0,
              dueDate: [2026, 11, 30],
              principalLoanBalanceOutstanding: 2000,
            },
            {
              period: 1,
              daysInPeriod: 31,
              dueDate: [2026, 12, 31],
              obligationsMetOnDate: [2026, 12, 31],
              principalLoanBalanceOutstanding: 1000,
              principalDue: 1000,
              interestDue: 50,
              feeChargesDue: 0,
              penaltyChargesDue: 0,
              totalDueForPeriod: 1050,
              totalPaidForPeriod: 1050,
              totalPaidInAdvanceForPeriod: 0,
              totalPaidLateForPeriod: 0,
              totalOutstandingForPeriod: 0,
            },
            {
              period: 2,
              daysInPeriod: 31,
              dueDate: [2027, 1, 31],
              principalLoanBalanceOutstanding: 0,
              principalDue: 1000,
              interestDue: 50,
              feeChargesDue: 0,
              penaltyChargesDue: 0,
              totalDueForPeriod: 1050,
              totalPaidForPeriod: 0,
              totalPaidInAdvanceForPeriod: 0,
              totalPaidLateForPeriod: 0,
              totalOutstandingForPeriod: 1050,
            },
          ],
        },
      },
    })

    render(
      <MemoryRouter
        initialEntries={['/groups/24/loans-accounts/140/repayment-schedule']}
      >
        <Routes>
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/repayment-schedule"
            element={<LoansRepaymentScheduleTab />}
          />
        </Routes>
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(retrieveLoan).toHaveBeenCalledWith(
        140,
        undefined,
        'repaymentSchedule'
      )
    })

    expect(await screen.findByText(formatDate([2026, 11, 30]))).toBeTruthy()
    expect(
      screen.getAllByText(formatDate([2026, 12, 31])).length
    ).toBeGreaterThan(0)
    expect(screen.getByText(formatDate([2027, 1, 31]))).toBeTruthy()
    expect(screen.getByText('$2,100.00')).toBeTruthy()
  })
})
