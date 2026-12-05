/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useState } from 'react'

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
  type LoanOption,
} from '@/pages/loans/loans-view/loan-view-shared'

/** A standing instruction as GET /standinginstructions returns it */
type StandingInstruction = {
  id: number
  name?: string
  status?: LoanOption
  instructionType?: LoanOption
  amount?: number
  validFrom?: number[]
  validTill?: number[]
  fromClient?: { id?: number; displayName?: string }
  toClient?: { id?: number; displayName?: string }
  fromAccount?: { accountNo?: string }
  toAccount?: { accountNo?: string }
  fromAccountType?: LoanOption
  toAccountType?: LoanOption
}

/** fromAccountType 1: the instruction pays from a loan account */
const LOAN_ACCOUNT_TYPE = 1

/**
 * Loan account > Standing Instructions tab: the standing instructions that
 * transfer from this loan, as in the Angular web app.
 */
const LoansStandingInstructionsTab = () => {
  const { loan } = useLoanView()
  const [instructions, setInstructions] = useState<
    StandingInstruction[] | null
  >(null)
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<StandingInstruction | null>(null)
  const [busy, setBusy] = useState(false)
  const [dialogError, setDialogError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!loan?.id || !loan.clientId) return
    setError(null)
    try {
      const res = await fineract.get<{ pageItems?: StandingInstruction[] }>(
        'v1/standinginstructions',
        {
          params: {
            clientId: loan.clientId,
            clientName: loan.clientName,
            fromAccountId: loan.id,
            fromAccountType: LOAN_ACCOUNT_TYPE,
            locale: 'en',
            dateFormat: 'dd MMMM yyyy',
            limit: 50,
            offset: 0,
          },
        }
      )
      setInstructions(res.data.pageItems ?? [])
    } catch (e) {
      setInstructions([])
      setError(
        datatableErrorMessage(e) ?? 'Could not load the standing instructions.'
      )
    }
  }, [loan?.id, loan?.clientId, loan?.clientName])

  useEffect(() => {
    load()
  }, [load])

  const confirmDelete = async () => {
    if (!deleting) return
    setBusy(true)
    setDialogError(null)
    try {
      // Fineract deletes a standing instruction with PUT ?command=delete
      await fineract.put(
        `v1/standinginstructions/${deleting.id}`,
        {},
        { params: { command: 'delete' } }
      )
      setDeleting(null)
      await load()
    } catch (e) {
      setDialogError(
        datatableErrorMessage(e) ?? 'Could not delete the standing instruction.'
      )
    } finally {
      setBusy(false)
    }
  }

  if (!loan) return <TabMessage>Loading...</TabMessage>
  if (error) return <ErrorMessage>{error}</ErrorMessage>
  if (!instructions) return <TabMessage>Loading...</TabMessage>
  if (!instructions.length)
    return <TabMessage>This loan has no standing instructions.</TabMessage>

  return (
    <div className="space-y-4">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Client</TableHead>
            <TableHead>From Account</TableHead>
            <TableHead>Beneficiary</TableHead>
            <TableHead>To Account</TableHead>
            <TableHead>Amount</TableHead>
            <TableHead>Validity</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-center">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {instructions.map(si => (
            <TableRow key={si.id}>
              <TableCell>{si.fromClient?.displayName ?? '—'}</TableCell>
              <TableCell>
                {si.fromAccountType?.value} {si.fromAccount?.accountNo ?? ''}
              </TableCell>
              <TableCell>
                {si.fromClient?.id === si.toClient?.id
                  ? 'Self'
                  : (si.toClient?.displayName ?? '—')}
              </TableCell>
              <TableCell>
                {si.toAccountType?.value} {si.toAccount?.accountNo ?? ''}
              </TableCell>
              <TableCell>
                {si.instructionType?.value}
                {si.amount != null ? ` / ${formatAmount(si.amount)}` : ''}
              </TableCell>
              <TableCell>
                {formatDate(si.validFrom)} to {formatDate(si.validTill)}
              </TableCell>
              <TableCell>{si.status?.value ?? '—'}</TableCell>
              <TableCell className="text-center">
                {si.status?.value !== 'Deleted' && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-600"
                    onClick={() => {
                      setDialogError(null)
                      setDeleting(si)
                    }}
                  >
                    Delete
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <AlertDialog
        open={Boolean(deleting)}
        onOpenChange={o => !o && !busy && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Standing Instruction</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete the standing instruction
              {deleting?.name ? ` ${deleting.name}` : ''}?
            </AlertDialogDescription>
          </AlertDialogHeader>
          {dialogError && <ErrorMessage>{dialogError}</ErrorMessage>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              className="bg-red-600 hover:bg-red-700"
              onClick={e => {
                e.preventDefault()
                confirmDelete()
              }}
            >
              {busy ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default LoansStandingInstructionsTab
