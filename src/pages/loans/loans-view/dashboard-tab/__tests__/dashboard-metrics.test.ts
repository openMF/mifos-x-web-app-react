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
  it('splits the expected repayment into repaid, overdue and outstanding', () => {
    const m = loanDashboardMetrics({
      principal: 1000,
      summary: {
        totalRepayment: 250,
        totalOutstanding: 850,
        interestCharged: 100,
        totalOverdue: 100,
        totalExpectedRepayment: 1000,
      },
    })
    expect(m.principal).toBe(1000)
    expect(m.repaidPercent).toBe(25)
    expect(m.overduePercent).toBe(10)
    expect(m.outstandingPercent).toBe(65)
    // the same split as amounts, for the amount view of the chart
    expect(m.repaidShare).toBe(250)
    expect(m.overdueShare).toBe(100)
    expect(m.outstandingShare).toBe(650)
  })

  it('keeps the shares between 0 and 100', () => {
    const m = loanDashboardMetrics({
      summary: { totalRepayment: 1200, totalExpectedRepayment: 1000 },
    })
    expect(m.repaidPercent).toBe(100)
    expect(m.outstandingPercent).toBe(0)
  })

  it('shows no progress when nothing is expected', () => {
    const m = loanDashboardMetrics({ summary: { totalRepayment: 50 } })
    expect(m.repaidPercent).toBe(0)
    expect(m.outstandingPercent).toBe(100)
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
      { label: 'Period 1', principal: 90, interest: 10 },
      { label: 'Period 2', principal: 95, interest: 5 },
    ])
  })
})
