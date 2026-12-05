/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatDate } from '@/lib/date-utils'
import { TabMessage } from '@/pages/loans/loans-view/loan-view-components'
import {
  formatAmount,
  useLoanView,
} from '@/pages/loans/loans-view/loan-view-shared'

/** The schedule the loan had before it was rescheduled */
type OriginalSchedule = {
  currency?: { code?: string }
  totalPrincipalExpected?: number
  totalInterestCharged?: number
  totalFeeChargesCharged?: number
  totalPenaltyChargesCharged?: number
  totalRepaymentExpected?: number
  periods?: {
    period?: number
    dueDate?: number[]
    principalDue?: number
    principalLoanBalanceOutstanding?: number
    interestOriginalDue?: number
    interestDue?: number
    feeChargesDue?: number
    penaltyChargesDue?: number
    totalDueForPeriod?: number
    totalOutstandingForPeriod?: number
  }[]
}

/**
 * Loan account > Original Schedule tab: the repayment schedule before the
 * loan was rescheduled, as in the Angular web app.
 */
const LoansOriginalScheduleTab = () => {
  const { loan } = useLoanView()
  if (!loan) return <TabMessage>Loading...</TabMessage>

  const schedule = loan.originalSchedule as OriginalSchedule | undefined
  // every row, the disbursement rows (which have no period number) included
  const periods = schedule?.periods ?? []
  if (!schedule || !periods.some(p => p.period))
    return <TabMessage>This loan has no original schedule.</TabMessage>

  const currency = schedule.currency?.code ?? loan.currency?.code ?? ''
  const totals: [string, number | undefined][] = [
    ['Principal', schedule.totalPrincipalExpected],
    ['Interest', schedule.totalInterestCharged],
    ['Fees', schedule.totalFeeChargesCharged],
    ['Penalties', schedule.totalPenaltyChargesCharged],
    ['Total Repayment', schedule.totalRepaymentExpected],
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {totals.map(([label, value]) => (
          <div
            key={label}
            className="rounded-md border border-zinc-200 dark:border-zinc-700 p-3"
          >
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              {label}
            </div>
            <div className="font-semibold">
              {currency} {formatAmount(value)}
            </div>
          </div>
        ))}
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>#</TableHead>
            <TableHead>Date</TableHead>
            <TableHead className="text-right">Principal Due</TableHead>
            <TableHead className="text-right">Balance of Loan</TableHead>
            <TableHead className="text-right">Interest</TableHead>
            <TableHead className="text-right">Fees</TableHead>
            <TableHead className="text-right">Penalties</TableHead>
            <TableHead className="text-right">Outstanding</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {periods.map((p, i) => (
            <TableRow key={i}>
              <TableCell>{p.period ?? ''}</TableCell>
              <TableCell>{formatDate(p.dueDate)}</TableCell>
              <TableCell className="text-right">
                {formatAmount(p.principalDue)}
              </TableCell>
              <TableCell className="text-right">
                {formatAmount(p.principalLoanBalanceOutstanding)}
              </TableCell>
              <TableCell className="text-right">
                {formatAmount(p.interestOriginalDue ?? p.interestDue)}
              </TableCell>
              <TableCell className="text-right">
                {formatAmount(p.feeChargesDue)}
              </TableCell>
              <TableCell className="text-right">
                {formatAmount(p.penaltyChargesDue)}
              </TableCell>
              <TableCell className="text-right">
                {formatAmount(
                  p.totalOutstandingForPeriod ?? p.totalDueForPeriod
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

export default LoansOriginalScheduleTab
