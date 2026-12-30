/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { PaperPlaneTiltIcon, WarningCircleIcon } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'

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

export function DiscardApprovalDialog({
  open,
  onKeep,
  onSend,
  restoreFocus,
}: {
  open: boolean
  onKeep: () => void
  onSend: () => void
  restoreFocus: () => void
}) {
  const { t } = useTranslation('copilot')
  return (
    <AlertDialog
      open={open}
      onOpenChange={next => {
        if (!next) onKeep()
      }}
    >
      <AlertDialogContent
        className="rounded-2xl border-amber-200 shadow-2xl sm:max-w-md dark:border-amber-400/25"
        onCloseAutoFocus={event => {
          event.preventDefault()
          restoreFocus()
        }}
      >
        <AlertDialogHeader className="text-start">
          <span className="mb-1 grid size-11 place-items-center rounded-xl ring-1 ring-amber-200 dark:ring-amber-400/25 bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
            <WarningCircleIcon
              weight="duotone"
              className="size-6"
              aria-hidden="true"
            />
          </span>
          <AlertDialogTitle>{t('approval.discard.title')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('approval.discard.text')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-col sm:flex-wrap">
          <AlertDialogCancel>{t('approval.discard.keep')}</AlertDialogCancel>
          <Button type="button" variant="destructive" onClick={onSend}>
            <PaperPlaneTiltIcon weight="bold" aria-hidden="true" />
            {t('approval.discard.send')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
