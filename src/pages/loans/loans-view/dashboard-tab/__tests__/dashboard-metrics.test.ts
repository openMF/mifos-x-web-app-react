/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import { loanDashboardMetrics } from '../dashboard-metrics'

describe('loanDashboardMetrics', () => {
  it('splits the money paid or owed into repaid, overdue and not yet due', () => {
    const m = loanDashboardMetrics({
      principal: 1000,
      summary: {
        totalRepayment: 250,
        totalOutstanding: 750,
        interestCharged: 100,
        totalOverdue: 100,
      },
    })
    expect(m.principal).toBe(1000)
    expect(m.notYetDue).toBe(650)
    expect(m.repaidPercent).toBe(25)
    expect(m.overduePercent).toBe(10)
    expect(m.notYetDuePercent).toBe(65)
    expect(m.hasProgress).toBe(true)
  })

  it('leaves waived amounts out of not yet due', () => {
    // 1100 expected, 1000 repaid, 100 interest waived: nothing is owed
    const m = loanDashboardMetrics({
      summary: { totalRepayment: 1000, totalOutstanding: 0 },
    })
    expect(m.notYetDue).toBe(0)
    expect(m.repaidPercent).toBe(100)
    expect(m.notYetDuePercent).toBe(0)
  })

  it('shows the real amount repaid on an overpaid loan', () => {
    const m = loanDashboardMetrics({
      summary: { totalRepayment: 1200, totalOutstanding: 0 },
    })
    expect(m.totalRepaid).toBe(1200)
    expect(m.repaidPercent).toBe(100)
  })

  it('has no progress before anything is repaid or owed', () => {
    const m = loanDashboardMetrics({ principal: 1000 })
    expect(m.hasProgress).toBe(false)
    expect(m.repaidPercent).toBe(0)
    expect(m.notYetDuePercent).toBe(0)
    expect(loanDashboardMetrics(undefined).periods).toEqual([])
  })

  it('charts the installments, not the disbursement row', () => {
    const m = loanDashboardMetrics({
      repaymentSchedule: {
        periods: [
          { principalDue: 0 },
          { period: 1, principalDue: 90, interestDue: 10 },
          { period: 2, principalOriginalDue: 95, interestOriginalDue: 5 },
        ],
      },
    })
    expect(m.periods).toEqual([
      { period: 1, principal: 90, interest: 10 },
      { period: 2, principal: 95, interest: 5 },
    ])
  })
})
