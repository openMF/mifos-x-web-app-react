/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import fineract from '@/lib/axios'
import { datatableErrorMessage } from '@/lib/datatables-api'
import {
  ErrorMessage,
  TabMessage,
} from '@/pages/loans/loans-view/loan-view-components'
import {
  formatAmount,
  useLoanView,
} from '@/pages/loans/loans-view/loan-view-shared'

/** One capitalized income entry of GET /loans/{loanId}/deferredincome */
type CapitalizedIncome = {
  amount?: number
  amortizedAmount?: number
  unrecognizedAmount?: number
  amountAdjustment?: number
}

/**
 * Loan account > Deferred Income tab: the capitalized income of a loan and
 * how much of it is amortized, as in the Angular web app.
 */
const LoansDeferredIncomeTab = () => {
  const { loanId } = useParams()
  const { loan } = useLoanView()
  // the tab only applies when the product has the feature turned on
  const enabled =
    (loan as { enableIncomeCapitalization?: boolean } | undefined)
      ?.enableIncomeCapitalization !== false
  const [items, setItems] = useState<CapitalizedIncome[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!loanId || !enabled) return
    let cancelled = false
    setItems(null)
    setError(null)
    fineract
      .get<{ capitalizedIncomeData?: CapitalizedIncome[] }>(
        `v1/loans/${loanId}/deferredincome`
      )
      .then(res => {
        if (!cancelled) setItems(res.data.capitalizedIncomeData ?? [])
      })
      .catch(e => {
        if (cancelled) return
        setItems([])
        setError(
          datatableErrorMessage(e) ?? 'Could not load the deferred income.'
        )
      })
    return () => {
      cancelled = true
    }
  }, [loanId, enabled])

  if (!enabled)
    return (
      <TabMessage>
        Income capitalization is not enabled for this loan.
      </TabMessage>
    )
  if (error) return <ErrorMessage>{error}</ErrorMessage>
  if (!items) return <TabMessage>Loading...</TabMessage>
  if (!items.length)
    return <TabMessage>This loan has no capitalized income.</TabMessage>

  return (
    <div className="space-y-2">
      <h3 className="text-lg font-semibold">Capitalized Income</h3>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead className="text-right">Amortized Amount</TableHead>
            <TableHead className="text-right">Unrecognized Amount</TableHead>
            <TableHead className="text-right">Adjustment Amount</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item, index) => (
            <TableRow key={index}>
              <TableCell className="text-right">
                {formatAmount(item.amount)}
              </TableCell>
              <TableCell className="text-right">
                {formatAmount(item.amortizedAmount)}
              </TableCell>
              <TableCell className="text-right">
                {formatAmount(item.unrecognizedAmount)}
              </TableCell>
              <TableCell className="text-right">
                {item.amountAdjustment
                  ? formatAmount(item.amountAdjustment)
                  : '—'}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

export default LoansDeferredIncomeTab
