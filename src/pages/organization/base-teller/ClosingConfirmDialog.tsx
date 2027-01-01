/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { useTranslation } from 'react-i18next'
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

export interface ClosingConfirmDialogProps {
  open: boolean
  workflowLabel: string
  kind: 'end-of-day' | 'cash-register'
  cashierName: string | null
  tellerName: string | null
  onConfirm: () => void
  onCancel: () => void
}

export const ClosingConfirmDialog = ({
  open,
  workflowLabel,
  kind,
  cashierName,
  tellerName,
  onConfirm,
  onCancel,
}: ClosingConfirmDialogProps) => {
  const { t } = useTranslation(['organization', 'common'])

  return (
    <AlertDialog
      open={open}
      onOpenChange={nextOpen => {
        if (!nextOpen) onCancel()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t('baseTeller.closingDialog.title', { workflow: workflowLabel })}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-sm text-zinc-600 dark:text-zinc-300">
              <p>
                {t(
                  kind === 'end-of-day'
                    ? 'baseTeller.closingDialog.endOfDayConsequence'
                    : 'baseTeller.closingDialog.consequence'
                )}
              </p>
              {(tellerName || cashierName) && (
                <p className="font-medium text-zinc-800 dark:text-zinc-100">
                  {[tellerName, cashierName].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onCancel}>
            {t('common:actions.cancel')}
          </AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>
            {t('baseTeller.closings.start')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
