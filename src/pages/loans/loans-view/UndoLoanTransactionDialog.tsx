/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useState, type RefObject } from 'react'

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { LoanTransactionsApi } from '@/fineract-api'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { ErrorMessage } from '@/pages/loans/loans-view/loan-view-components'

const loanTransactionsApi = new LoanTransactionsApi(getConfiguration())

/** A loan transaction that is undone with a bare command, as the Angular web app does it */
export interface LoanUndo {
  label: string
  /** What is undone, as the question names it */
  what: string
  command: 'undo-charge-off' | 'undoReAge' | 'undoReAmortize'
}

interface Props {
  loanId?: string
  undo: LoanUndo | null
  /** Holds the actions menu, whose button gets the focus back on close */
  returnFocusTo?: RefObject<HTMLElement | null>
  onClose: () => void
  onDone: () => void
}

/** Asks before undoing a charge-off, re-age or re-amortization, then posts it */
const UndoLoanTransactionDialog = ({
  loanId,
  undo,
  returnFocusTo,
  onClose,
  onDone,
}: Props) => {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const close = () => {
    if (saving) return
    setError(null)
    onClose()
  }

  const confirm = async () => {
    if (!loanId || !undo) return
    setSaving(true)
    setError(null)
    try {
      await loanTransactionsApi.executeLoanTransaction(
        Number(loanId),
        {},
        undo.command
      )
      onDone()
    } catch (e) {
      console.error(`${undo.command} failed`, e)
      setError(
        datatableErrorMessage(e) ??
          `Could not undo the ${undo.what}. Please try again.`
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <AlertDialog open={Boolean(undo)} onOpenChange={open => !open && close()}>
      <AlertDialogContent
        // Opened from a menu item that is gone by now, so Radix has nothing
        // to give the focus back to
        onCloseAutoFocus={e => {
          e.preventDefault()
          returnFocusTo?.current?.querySelector('button')?.focus()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{undo?.label}</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to undo the {undo?.what} on this loan?
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <AlertDialogFooter>
          <AlertDialogCancel className="cursor-pointer" disabled={saving}>
            Cancel
          </AlertDialogCancel>
          {/* A plain button, so the dialog stays open to show a failure */}
          <Button
            className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
            onClick={confirm}
            disabled={saving}
          >
            {saving ? 'Submitting...' : 'Confirm'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export default UndoLoanTransactionDialog
