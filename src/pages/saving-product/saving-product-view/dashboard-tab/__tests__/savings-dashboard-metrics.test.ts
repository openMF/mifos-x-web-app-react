/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import { savingsDashboardMetrics } from '../savings-dashboard-metrics'

describe('savingsDashboardMetrics', () => {
  it('reads the summary totals', () => {
    const m = savingsDashboardMetrics({
      nominalAnnualInterestRate: 5,
      summary: {
        accountBalance: 380,
        availableBalance: 260,
        totalDeposits: 500,
        totalWithdrawals: 120,
        totalInterestEarned: 4.5,
      },
    })
    expect(m).toMatchObject({
      currentBalance: 380,
      availableBalance: 260,
      totalDeposits: 500,
      totalWithdrawals: 120,
      interestEarned: 4.5,
      interestRate: 5,
    })
  })

  it('uses the balance as the available balance when there is none', () => {
    const m = savingsDashboardMetrics({ summary: { accountBalance: 75 } })
    expect(m.availableBalance).toBe(75)
    expect(m.totalDeposits).toBe(0)
  })

  it('walks the balance oldest first, from 0 on the activation date', () => {
    const m = savingsDashboardMetrics({
      timeline: { activatedOnDate: [2026, 11, 1] },
      // Fineract lists the newest transaction first
      transactions: [
        { id: 3, date: [2026, 12, 5], runningBalance: 380 },
        { id: 2, date: [2026, 12, 3], runningBalance: 999, reversed: true },
        { id: 1, date: [2026, 12, 1], runningBalance: 500 },
      ],
    })
    expect(m.balanceTrend).toEqual([
      { label: '1/11', balance: 0 },
      { label: '1/12', balance: 500 },
      { label: '5/12', balance: 380 },
    ])
  })

  it('has no trend without transactions', () => {
    const m = savingsDashboardMetrics({
      timeline: { activatedOnDate: [2026, 11, 1] },
      transactions: [],
    })
    expect(m.balanceTrend).toEqual([])
  })
})
