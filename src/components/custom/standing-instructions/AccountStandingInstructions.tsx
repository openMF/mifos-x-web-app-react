/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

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

/** Fineract's account types for fromAccountType */
const STANDING_INSTRUCTION_ACCOUNT_TYPE = {
  loan: 1,
  savings: 2,
} as const

/** How many instructions one request asks for; the rest come in later pages */
const PAGE_SIZE = 50

type AccountStandingInstructionsProps = {
  /** The loan or savings account the instructions transfer from */
  accountId?: number
  accountType: keyof typeof STANDING_INSTRUCTION_ACCOUNT_TYPE
  clientId?: number
  clientName?: string
}

/**
 * The standing instructions that transfer from a loan or savings account,
 * with a delete action, as the Standing Instructions tab of both accounts
 * shows them in the Angular web app.
 */
const AccountStandingInstructions = ({
  accountId,
  accountType,
  clientId,
  clientName,
}: AccountStandingInstructionsProps) => {
  const [instructions, setInstructions] = useState<
    StandingInstruction[] | null
  >(null)
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<StandingInstruction | null>(null)
  const [busy, setBusy] = useState(false)
  const [dialogError, setDialogError] = useState<string | null>(null)

  // only the latest request may fill the list, so a slow answer for the
  // account shown before can't replace the current account's instructions
  const requestId = useRef(0)

  const load = useCallback(async () => {
    if (!accountId || !clientId) return
    const id = ++requestId.current
    setError(null)
    try {
      const all: StandingInstruction[] = []
      // every page, so instructions after the first PAGE_SIZE are listed too
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const res = await fineract.get<{
          pageItems?: StandingInstruction[]
          totalFilteredRecords?: number
        }>('v1/standinginstructions', {
          params: {
            clientId,
            clientName,
            fromAccountId: accountId,
            fromAccountType: STANDING_INSTRUCTION_ACCOUNT_TYPE[accountType],
            locale: 'en',
            dateFormat: 'dd MMMM yyyy',
            limit: PAGE_SIZE,
            offset,
          },
        })
        if (id !== requestId.current) return
        const items = res.data.pageItems ?? []
        all.push(...items)
        const total = res.data.totalFilteredRecords ?? all.length
        if (items.length < PAGE_SIZE || all.length >= total) break
      }
      setInstructions(all)
    } catch (e) {
      if (id !== requestId.current) return
      setInstructions([])
      setError(
        datatableErrorMessage(e) ?? 'Could not load the standing instructions.'
      )
    }
  }, [accountId, accountType, clientId, clientName])

  // a different account starts from an empty list, not the previous one's
  useEffect(() => {
    setInstructions(null)
    setDeleting(null)
  }, [accountId])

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

  if (error) return <ErrorMessage>{error}</ErrorMessage>
  if (!instructions) return <TabMessage>Loading...</TabMessage>
  if (!instructions.length)
    return (
      <TabMessage>
        This {accountType === 'loan' ? 'loan' : 'savings account'} has no
        standing instructions.
      </TabMessage>
    )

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

export default AccountStandingInstructions
