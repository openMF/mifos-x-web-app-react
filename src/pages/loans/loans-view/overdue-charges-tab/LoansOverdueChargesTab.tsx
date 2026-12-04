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
import { TabMessage } from '@/pages/loans/loans-view/loan-view-components'
import {
  formatAmount,
  useLoanView,
} from '@/pages/loans/loans-view/loan-view-shared'

/**
 * Loan account > Overdue Charges tab: the penalties the loan product adds
 * when an installment is overdue, as in the Angular web app.
 */
const LoansOverdueChargesTab = () => {
  const { loan } = useLoanView()
  if (!loan) return <TabMessage>Loading...</TabMessage>

  const charges = loan.overdueCharges ?? []
  if (!charges.length)
    return <TabMessage>This loan has no overdue charges.</TabMessage>

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Type</TableHead>
          <TableHead className="text-right">Amount</TableHead>
          <TableHead>Collected On</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {charges.map(c => (
          <TableRow key={c.id}>
            <TableCell>{c.name ?? '—'}</TableCell>
            <TableCell>{c.chargeCalculationType?.value ?? '—'}</TableCell>
            <TableCell className="text-right">
              {c.currency?.displaySymbol ?? ''} {formatAmount(c.amount)}
            </TableCell>
            <TableCell>{c.chargeTimeType?.value ?? '—'}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

export default LoansOverdueChargesTab
