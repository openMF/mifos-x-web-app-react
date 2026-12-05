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
  currency?: { displaySymbol?: string }
  summary?: {
    totalRepayment?: number
    totalOutstanding?: number
    interestCharged?: number
    totalOverdue?: number
    totalExpectedRepayment?: number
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

/** The figures the dashboard shows, worked out as in the Angular web app */
export const loanDashboardMetrics = (loan?: DashboardLoan) => {
  const summary = loan?.summary ?? {}
  const totalRepaid = summary.totalRepayment ?? 0
  const totalOverdue = summary.totalOverdue ?? 0
  const totalExpected = summary.totalExpectedRepayment ?? 0
  const repaidPercent = totalExpected
    ? clampPercent((totalRepaid / totalExpected) * 100)
    : 0
  const overduePercent = totalExpected
    ? clampPercent((totalOverdue / totalExpected) * 100)
    : 0
  return {
    principal: loan?.principal ?? 0,
    totalRepaid,
    outstanding: summary.totalOutstanding ?? 0,
    interestCharged: summary.interestCharged ?? 0,
    totalOverdue,
    repaidPercent,
    overduePercent,
    outstandingPercent: Math.max(0, 100 - repaidPercent - overduePercent),
    // the amounts behind the three shares of the expected repayment; the
    // last one is the part not yet due, so it leaves out the overdue amount
    repaidShare: Math.min(totalRepaid, totalExpected),
    overdueShare: Math.min(totalOverdue, totalExpected),
    outstandingShare: Math.max(0, totalExpected - totalRepaid - totalOverdue),
    // the repayment schedule without the disbursement row (period 0)
    periods: (loan?.repaymentSchedule?.periods ?? [])
      .filter(p => (p.period ?? 0) > 0)
      .map(p => ({
        label: `Period ${p.period}`,
        principal: p.principalDue ?? p.principalOriginalDue ?? 0,
        interest: p.interestDue ?? p.interestOriginalDue ?? 0,
      })),
  }
}
