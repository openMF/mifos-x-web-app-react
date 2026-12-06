/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { SavingsAccount } from '../savings-view-shared'

export type BalancePoint = { label: string; balance: number }

export type SavingsDashboardMetrics = {
  currentBalance: number
  availableBalance: number
  totalDeposits: number
  totalWithdrawals: number
  interestEarned: number
  interestRate: number
  /** The balance after each transaction, oldest first */
  balanceTrend: BalancePoint[]
}

/** d/M, as the Angular dashboard labels the trend */
const shortDate = (date?: number[]) =>
  date && date.length >= 3 ? `${date[2]}/${date[1]}` : ''

/**
 * The figures of the savings account Dashboard tab, worked out as in the
 * Angular web app: the summary totals, and the running balance after each
 * transaction, starting from 0 on the activation date. Reversed transactions
 * are left out of the trend, since their balance no longer applies.
 */
export function savingsDashboardMetrics(
  account: SavingsAccount
): SavingsDashboardMetrics {
  const summary = account.summary ?? {}
  const currentBalance = summary.accountBalance ?? 0

  // Fineract lists the newest transaction first
  const transactions = [...(account.transactions ?? [])]
    .reverse()
    .filter(t => !t.reversed && t.runningBalance != null)

  const balanceTrend: BalancePoint[] = transactions.map(t => ({
    label: shortDate(t.date),
    balance: t.runningBalance ?? 0,
  }))
  const activated = account.timeline?.activatedOnDate
  if (balanceTrend.length && activated) {
    balanceTrend.unshift({ label: shortDate(activated), balance: 0 })
  }

  return {
    currentBalance,
    availableBalance: summary.availableBalance ?? currentBalance,
    totalDeposits: summary.totalDeposits ?? 0,
    totalWithdrawals: summary.totalWithdrawals ?? 0,
    interestEarned: summary.totalInterestEarned ?? 0,
    interestRate: account.nominalAnnualInterestRate ?? 0,
    balanceTrend,
  }
}
