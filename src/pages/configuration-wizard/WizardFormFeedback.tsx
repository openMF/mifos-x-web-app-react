/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'

interface WizardOfficesFormStatusProps {
  loadingOffices: boolean
  errorMessage: string | null
  isBusy: boolean
}

/** Shared office-loading, request-error, and saving banners for wizard forms. */
export const WizardOfficesFormStatus = ({
  loadingOffices,
  errorMessage,
  isBusy,
}: WizardOfficesFormStatusProps) => {
  const { t } = useTranslation(['organization'])

  return (
    <>
      {loadingOffices && (
        <p
          role="status"
          className="mb-4 text-sm text-zinc-600 dark:text-zinc-400"
        >
          {t('configurationWizard.forms.loadingOffices')}
        </p>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="mb-6 rounded-md border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
        >
          {errorMessage}
        </div>
      )}

      {isBusy && (
        <p
          role="status"
          className="mb-4 text-sm text-zinc-600 dark:text-zinc-400"
        >
          {t('configurationWizard.forms.saving')}
        </p>
      )}
    </>
  )
}

interface WizardFieldErrorProps {
  id: string
  show: boolean
  message?: string
}

/** Inline accessible validation alert bound via aria-describedby. */
export const WizardFieldError = ({
  id,
  show,
  message,
}: WizardFieldErrorProps) => {
  if (!show || !message) return null
  return (
    <p id={id} role="alert" className="text-sm text-destructive">
      {message}
    </p>
  )
}
