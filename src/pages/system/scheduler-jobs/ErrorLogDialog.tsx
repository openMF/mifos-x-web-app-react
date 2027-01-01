/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

/** The full stack trace of a failed run, shown as plain text */
const ErrorLogDialog = ({
  log,
  onClose,
  onCloseAutoFocus,
}: {
  log: string
  onClose: () => void
  onCloseAutoFocus: (event: Event) => void
}) => {
  const { t } = useTranslation('organization')
  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent
        className="sm:max-w-3xl"
        aria-describedby={undefined}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>{t('jobs.errorLog.title')}</DialogTitle>
        </DialogHeader>
        {/* Focusable so that keyboard users can scroll a long trace */}
        <pre
          tabIndex={0}
          className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-words text-xs"
        >
          {log}
        </pre>
      </DialogContent>
    </Dialog>
  )
}

export default ErrorLogDialog
