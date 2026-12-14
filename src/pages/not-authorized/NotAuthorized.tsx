/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { ArrowLeft, ShieldAlert } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

/** Shown in place of a page the signed-in user's role does not allow. */
const NotAuthorized = ({ permission }: { permission?: string }) => {
  const navigate = useNavigate()
  const { t } = useTranslation('common')

  return (
    <div
      role="alert"
      className="mx-auto mt-16 flex max-w-lg flex-col items-center rounded-lg bg-white p-8 text-center shadow-md dark:bg-zinc-800"
    >
      <ShieldAlert className="h-12 w-12 text-[#1074b9]" aria-hidden="true" />
      <h1 className="mt-4 text-xl font-semibold text-zinc-800 dark:text-zinc-100">
        {t('status.notAuthorizedTitle')}
      </h1>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
        {t('status.notAuthorized')}
      </p>
      {permission && (
        <p className="mt-2 font-mono text-xs text-zinc-500 dark:text-zinc-400">
          {permission}
        </p>
      )}
      <Button
        onClick={() => navigate(-1)}
        className="mt-6 bg-[#1074b9] text-white hover:bg-[#0e6aa5]"
      >
        <ArrowLeft className="mr-1" />
        {t('actions.back')}
      </Button>
    </div>
  )
}

export default NotAuthorized
