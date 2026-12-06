/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
/** The parts of the loan the dashboard reads (GET /loans/{id}?associations=all) */
export type DashboardLoan = {
  principal?: number
  currency?: { displaySymbol?: string; decimalPlaces?: number }
  summary?: {
    totalRepayment?: number
    totalOutstanding?: number
    interestCharged?: number
    totalOverdue?: number
  }
  repaymentSchedule?: {
    periods?: {
      period?: number
      principalDue?: number
      principalOriginalDue?: number
      interestDue?: number
      interestOriginalDue?: number
    }[]
  }
}

const clampPercent = (value: number) => Math.min(100, Math.max(0, value))
const positive = (value?: number) => Math.max(0, value ?? 0)

/**
 * The figures the dashboard shows. The repayment progress splits the money
 * paid or still owed: repaid, overdue, and the rest of the outstanding balance
 * (not yet due). Waived and written-off amounts are neither paid nor owed, so
 * they are left out, and an overpaid loan shows what was really repaid.
 */
export const loanDashboardMetrics = (loan?: DashboardLoan) => {
  const summary = loan?.summary ?? {}
  const totalRepaid = positive(summary.totalRepayment)
  const totalOverdue = positive(summary.totalOverdue)
  const outstanding = positive(summary.totalOutstanding)
  const notYetDue = Math.max(0, outstanding - totalOverdue)
  const total = totalRepaid + totalOverdue + notYetDue
  const share = (value: number) =>
    total > 0 ? clampPercent((value / total) * 100) : 0
  return {
    principal: loan?.principal ?? 0,
    totalRepaid,
    outstanding,
    interestCharged: summary.interestCharged ?? 0,
    totalOverdue,
    // false before anything is repaid or owed, such as on an approved loan
    hasProgress: total > 0,
    repaidPercent: share(totalRepaid),
    overduePercent: share(totalOverdue),
    notYetDuePercent: share(notYetDue),
    notYetDue,
    // the repayment schedule without the disbursement row (period 0)
    periods: (loan?.repaymentSchedule?.periods ?? [])
      .filter(p => (p.period ?? 0) > 0)
      .map(p => ({
        period: p.period ?? 0,
        principal: p.principalDue ?? p.principalOriginalDue ?? 0,
        interest: p.interestDue ?? p.interestOriginalDue ?? 0,
      })),
  }
}
