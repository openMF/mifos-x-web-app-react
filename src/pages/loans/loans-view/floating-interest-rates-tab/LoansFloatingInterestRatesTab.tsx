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
import { useLoanView } from '@/pages/loans/loans-view/loan-view-shared'

/**
 * Loan account > Floating Interest Rates tab: the rate periods of a loan whose
 * product is linked to a floating rate, as in the Angular web app.
 */
const LoansFloatingInterestRatesTab = () => {
  const { loan } = useLoanView()
  if (!loan) return <TabMessage>Loading...</TabMessage>

  const periods = loan.interestRatesPeriods ?? []
  if (!periods.length)
    return (
      <TabMessage>This loan has no floating interest rate periods.</TabMessage>
    )

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>From Date</TableHead>
          <TableHead className="text-right">Interest Rate (%)</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {periods.map((p, index) => (
          <TableRow key={`${p.fromDate?.join('-')}-${index}`}>
            <TableCell>{formatDate(p.fromDate)}</TableCell>
            <TableCell className="text-right">
              {p.effectiveInterestRate ?? '—'}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

export default LoansFloatingInterestRatesTab
