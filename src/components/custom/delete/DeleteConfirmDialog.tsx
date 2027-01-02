/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { getFineractErrorMessage } from '@/lib/password-renewal'

interface DeleteConfirmDialogProps {
  /** The button that opens the dialog */
  children: ReactElement
  /** Deletes the record; a rejection is reported to the user */
  onConfirm: () => Promise<void>
}

/** Asks before a record is deleted and says why if that fails. */
export const DeleteConfirmDialog = ({
  children,
  onConfirm,
}: DeleteConfirmDialogProps) => {
  const { t } = useTranslation('common')

  const handleConfirm = async () => {
    try {
      await onConfirm()
    } catch (err) {
      console.error('Failed to delete', err)
      toast.error(getFineractErrorMessage(err, t('ui.deleteFailed')))
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('actions.delete')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('ui.confirmDelete')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('actions.cancel')}</AlertDialogCancel>
          <AlertDialogAction
            className="bg-red-600 hover:bg-red-700 text-white"
            onClick={handleConfirm}
          >
            {t('actions.delete')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
