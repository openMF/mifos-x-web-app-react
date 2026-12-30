/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { RescheduleLoansApi } from '@/fineract-api'
import { usePermissions } from '@/hooks/use-permissions'
import { businessDateInputValue } from '@/lib/business-date'
import { formatDate, inputToFineractDate } from '@/lib/date-utils'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  ErrorMessage,
  TabMessage,
} from '@/pages/loans/loans-view/loan-view-components'
import { useLoanView } from '@/pages/loans/loans-view/loan-view-shared'

const rescheduleLoansApi = new RescheduleLoansApi(getConfiguration())

/** A reschedule request as GET /rescheduleloans?loanId= returns it */
type RescheduleRequest = {
  id: number
  rescheduleFromDate?: number[]
  rescheduleReasonCodeValue?: { name?: string }
  statusEnum?: { value?: string; pendingApproval?: boolean }
}

type Decision = { request: RescheduleRequest; command: 'approve' | 'reject' }

/**
 * Loan account > Loan Reschedules tab: the loan's reschedule requests, and
 * approve or reject for a pending one, as in the Angular web app.
 */
const RescheduleRequests = () => {
  const { loan, reload } = useLoanView()
  const { can } = usePermissions()
  const [requests, setRequests] = useState<RescheduleRequest[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [deciding, setDeciding] = useState<Decision | null>(null)
  const [busy, setBusy] = useState(false)
  const [dialogError, setDialogError] = useState<string | null>(null)
  // The button that opened the dialog, which gets the focus back on close
  const opener = useRef<HTMLButtonElement | null>(null)

  const ask = (
    e: React.MouseEvent<HTMLButtonElement>,
    request: RescheduleRequest,
    command: Decision['command']
  ) => {
    opener.current = e.currentTarget
    setDialogError(null)
    setDeciding({ request, command })
  }

  const load = useCallback(async () => {
    if (!loan?.id) return
    setError(null)
    try {
      const res = await rescheduleLoansApi.retrieveAllRescheduleRequest(
        undefined,
        loan.id
      )
      setRequests((res.data ?? []) as unknown as RescheduleRequest[])
    } catch (e) {
      setRequests([])
      setError(
        datatableErrorMessage(e) ?? 'Could not load the reschedule requests.'
      )
    }
  }, [loan?.id])

  useEffect(() => {
    load()
  }, [load])

  const decide = async () => {
    if (!deciding) return
    const { request, command } = deciding
    setBusy(true)
    setDialogError(null)
    try {
      // Dated on the business date, as the Angular web app does
      const date = inputToFineractDate(await businessDateInputValue())
      await rescheduleLoansApi.updateLoanRescheduleRequest(
        request.id,
        {
          ...(command === 'approve'
            ? { approvedOnDate: date }
            : { rejectedOnDate: date }),
          dateFormat: 'dd MMMM yyyy',
          locale: 'en',
        },
        command
      )
      setDeciding(null)
      // Approving changes the repayment schedule shown on the other tabs
      if (command === 'approve') reload?.()
      await load()
    } catch (e) {
      setDialogError(
        datatableErrorMessage(e) ?? `Could not ${command} the request.`
      )
    } finally {
      setBusy(false)
    }
  }

  if (error) return <ErrorMessage>{error}</ErrorMessage>
  if (!requests) return <TabMessage>Loading...</TabMessage>
  if (!requests.length)
    return <TabMessage>This loan has no reschedule requests.</TabMessage>

  const approving = deciding?.command === 'approve'

  return (
    <div className="space-y-4">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>#</TableHead>
            <TableHead>From Date</TableHead>
            <TableHead>Reason</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-center">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {requests.map(request => (
            <TableRow key={request.id}>
              <TableCell>{request.id}</TableCell>
              <TableCell>{formatDate(request.rescheduleFromDate)}</TableCell>
              <TableCell>
                {request.rescheduleReasonCodeValue?.name ?? '—'}
              </TableCell>
              <TableCell>{request.statusEnum?.value ?? '—'}</TableCell>
              <TableCell className="text-center">
                {request.statusEnum?.pendingApproval && (
                  <div className="flex justify-center gap-2">
                    {can('APPROVE_RESCHEDULELOAN') && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-[#1074b9]"
                        aria-label={`Approve request ${request.id}`}
                        onClick={e => ask(e, request, 'approve')}
                      >
                        Approve
                      </Button>
                    )}
                    {can('REJECT_RESCHEDULELOAN') && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-red-600"
                        aria-label={`Reject request ${request.id}`}
                        onClick={e => ask(e, request, 'reject')}
                      >
                        Reject
                      </Button>
                    )}
                  </div>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <AlertDialog
        open={Boolean(deciding)}
        onOpenChange={o => !o && !busy && setDeciding(null)}
      >
        <AlertDialogContent
          onCloseAutoFocus={e => {
            // No AlertDialogTrigger, so Radix has nothing to focus. After a
            // decision the row's buttons are gone and the focus stays put.
            e.preventDefault()
            if (opener.current?.isConnected) opener.current.focus()
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>
              {approving ? 'Approve' : 'Reject'} Loan Reschedule
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to {approving ? 'approve' : 'reject'} loan
              reschedule request {deciding?.request.id}?
            </AlertDialogDescription>
          </AlertDialogHeader>
          {dialogError && <ErrorMessage>{dialogError}</ErrorMessage>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              className={
                approving
                  ? 'bg-[#1074b9] hover:bg-[#1074c9]'
                  : 'bg-red-600 hover:bg-red-700'
              }
              onClick={e => {
                e.preventDefault()
                decide()
              }}
            >
              {busy ? 'Submitting...' : approving ? 'Approve' : 'Reject'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// A new tab for each loan, so nothing of the loan before stays on the next one
const LoansRescheduleLoanTab = () => {
  const { loan } = useLoanView()
  const { loanId } = useParams()
  // LoansView keeps the old loan until the loan in the URL loads
  if (!loan || loan.id !== Number(loanId))
    return <TabMessage>Loading...</TabMessage>
  return <RescheduleRequests key={loan.id} />
}

export default LoansRescheduleLoanTab
