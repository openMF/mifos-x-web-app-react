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
import { formatDate } from '@/lib/date-utils'
import { datatableErrorMessage } from '@/lib/datatables-api'
import {
  ErrorMessage,
  TabMessage,
} from '@/pages/loans/loans-view/loan-view-components'
import {
  formatAmount,
  useLoanView,
} from '@/pages/loans/loans-view/loan-view-shared'

/** One entry of GET /loans/{loanId}/buydown-fees */
type BuyDownFee = {
  buyDownFeeDate?: number[] | string
  buyDownFeeAmount?: number
  amortizedAmount?: number
  notYetAmortizedAmount?: number
  adjustedAmount?: number
  chargedOffAmount?: number
}

/**
 * Loan account > Buy Down Fees tab: the buy down fees posted on the loan
 * and how much of each is amortized, as in the Angular web app.
 */
const LoansBuyDownFeesTab = () => {
  const { loanId } = useParams()
  const { loan } = useLoanView()
  // the tab only applies when the product has the feature turned on
  const enabled =
    (loan as { enableBuyDownFee?: boolean } | undefined)?.enableBuyDownFee !==
    false
  const [fees, setFees] = useState<BuyDownFee[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!loanId || !enabled) return
    let cancelled = false
    setFees(null)
    setError(null)
    fineract
      .get<BuyDownFee[]>(`v1/loans/${loanId}/buydown-fees`)
      .then(res => {
        if (!cancelled) setFees(res.data ?? [])
      })
      .catch(e => {
        if (cancelled) return
        setFees([])
        setError(
          datatableErrorMessage(e) ?? 'Could not load the buy down fees.'
        )
      })
    return () => {
      cancelled = true
    }
  }, [loanId, enabled])

  if (!enabled)
    return <TabMessage>Buy down fees are not enabled for this loan.</TabMessage>
  if (error) return <ErrorMessage>{error}</ErrorMessage>
  if (!fees) return <TabMessage>Loading...</TabMessage>
  if (!fees.length)
    return <TabMessage>This loan has no buy down fees.</TabMessage>

  return (
    <div className="space-y-2">
      <h3 className="text-lg font-semibold">Buy Down Fees</h3>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead className="text-right">Fee Amount</TableHead>
            <TableHead className="text-right">Amortized Amount</TableHead>
            <TableHead className="text-right">
              Not Yet Amortized Amount
            </TableHead>
            <TableHead className="text-right">Adjusted Amount</TableHead>
            <TableHead className="text-right">Charged Off Amount</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {fees.map((fee, index) => (
            <TableRow key={index}>
              <TableCell>{formatDate(fee.buyDownFeeDate)}</TableCell>
              <TableCell className="text-right">
                {formatAmount(fee.buyDownFeeAmount ?? 0)}
              </TableCell>
              <TableCell className="text-right">
                {formatAmount(fee.amortizedAmount ?? 0)}
              </TableCell>
              <TableCell className="text-right">
                {formatAmount(fee.notYetAmortizedAmount ?? 0)}
              </TableCell>
              <TableCell className="text-right">
                {formatAmount(fee.adjustedAmount ?? 0)}
              </TableCell>
              <TableCell className="text-right">
                {formatAmount(fee.chargedOffAmount ?? 0)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

export default LoansBuyDownFeesTab
