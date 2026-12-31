/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { FormEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { Button } from '@/components/ui/button'

interface ClientActionFrameProps {
  clientId?: string
  clientName?: string
  title: string
  error: string | null
  confirmDisabled: boolean
  submitting: boolean
  onSubmit: () => void
  onCancel: () => void
  children: ReactNode
}

/** The card with breadcrumbs, error and buttons around a client action form */
const ClientActionFrame = ({
  clientId,
  clientName,
  title,
  error,
  confirmDisabled,
  submitting,
  onSubmit,
  onCancel,
  children,
}: ClientActionFrameProps) => {
  const { t } = useTranslation('clients')
  const { t: tc } = useTranslation('common')

  return (
    <div className="min-h-screen px-6 py-10">
      <AppBreadCrumbs
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/clients' },
          {
            label: clientName ?? '',
            href: `/clients/${clientId}/general`,
            literal: true,
          },
          { label: title, current: true },
        ]}
      />

      <div className="max-w-3xl mx-auto">
        <div className="mt-6 bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm p-8">
          <h2 className="text-2xl font-semibold mb-6">{title}</h2>

          <form
            className="space-y-6"
            noValidate
            onSubmit={(e: FormEvent) => {
              e.preventDefault()
              onSubmit()
            }}
          >
            {children}

            {error && (
              <div
                role="alert"
                className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
              >
                {error}
              </div>
            )}

            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={onCancel}
                disabled={submitting}
              >
                {tc('actions.cancel')}
              </Button>
              <Button
                type="submit"
                className="bg-[#0e77b7] hover:bg-[#0662a3]"
                disabled={confirmDisabled || submitting}
              >
                {t('clientAction.confirm')}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}

export default ClientActionFrame
