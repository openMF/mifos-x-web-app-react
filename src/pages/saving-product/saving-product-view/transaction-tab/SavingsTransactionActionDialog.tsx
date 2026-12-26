/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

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
import { datatableErrorMessage } from '@/lib/datatables-api'
import { ErrorMessage } from '@/pages/loans/loans-view/loan-view-components'

import {
  isPendingApproval,
  runTransactionAction,
  useSavingsTransactionsContext,
  type SavingsTransaction,
  type SavingsTransactionAction,
} from './savings-transactions'

interface SavingsTransactionActionDialogProps {
  accountId: number
  transaction: SavingsTransaction
  action: SavingsTransactionAction
  onClose: () => void
  /** Called after Fineract accepted the action. */
  onDone: () => void
}

/** Asks before undoing a transaction or transfer, or releasing an amount. */
const SavingsTransactionActionDialog = ({
  accountId,
  transaction,
  action,
  onClose,
  onDone,
}: SavingsTransactionActionDialogProps) => {
  const { t } = useTranslation('savings')
  const { isSameTarget } = useSavingsTransactionsContext()
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const onConfirm = async () => {
    // the view then closes this dialog and says why
    if (isSameTarget?.() === false) return
    setRunning(true)
    setError(null)
    try {
      const response = await runTransactionAction(
        accountId,
        transaction,
        action
      )
      if (isPendingApproval(response)) {
        toast.info(t('transactions.sentForApproval'))
      }
      onDone()
    } catch (e) {
      console.error(`savings transaction ${action} failed`, e)
      setError(datatableErrorMessage(e) ?? t('errors.failed'))
      setRunning(false)
    }
  }

  return (
    <AlertDialog
      open
      onOpenChange={open => {
        if (!open && !running) onClose()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t(`transactions.${action}.title`)}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t(`transactions.${action}.confirm`, { id: transaction.id })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <div role="alert">
            <ErrorMessage>{error}</ErrorMessage>
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={running}>
            {t('buttons.cancel')}
          </AlertDialogCancel>
          <Button
            variant={action === 'release' ? 'default' : 'destructive'}
            className={
              action === 'release' ? 'bg-[#0e77b7] hover:bg-[#0662a3]' : ''
            }
            disabled={running}
            onClick={onConfirm}
          >
            {t('buttons.confirm')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export default SavingsTransactionActionDialog
