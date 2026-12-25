/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation } from 'react-router-dom'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useAccountBreadcrumbs } from '@/components/custom/breadcrumbs/accountBreadcrumbs'
import { Button } from '@/components/ui/button'
import { CentersApi } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { savingsAccountBasePath } from '@/pages/saving-product/saving-account-actions/savings-account-menu'

const centersApi = new CentersApi(getConfiguration())

type GuardStatus = 'loading' | 'verified' | 'mismatch' | 'error'

/**
 * Verifies that the savings account referenced by a `/centers/:id/savings-accounts/:accountId`
 * route (view tabs and action pages alike) belongs to that center before rendering it.
 * Distinguishes a confirmed mismatch from a failed `/centers/{id}/accounts` request.
 */
const CenterSavingsAccountGuard = () => {
  const { pathname } = useLocation()
  const { t } = useTranslation('savings')
  const { t: tc } = useTranslation('common')
  const breadcrumbs = useAccountBreadcrumbs()

  const base = savingsAccountBasePath(pathname)
  const match = base
    ? /^centers\/(\d+)\/savings-accounts\/(\d+)$/.exec(base)
    : null
  const centerId = match ? Number(match[1]) : null
  const accountId = match ? Number(match[2]) : null

  const [status, setStatus] = useState<GuardStatus>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (centerId === null || accountId === null) {
      setStatus('mismatch')
      return
    }
    let ignore = false
    setStatus('loading')
    ;(async () => {
      try {
        const res = await centersApi.retrieveGroupAccount(centerId)
        if (ignore) return
        const accounts = Array.from(res.data?.savingsAccounts ?? [])
        const belongsToCenter = accounts.some(
          acc => Number(acc.id) === accountId
        )
        setStatus(belongsToCenter ? 'verified' : 'mismatch')
      } catch (err) {
        if (!ignore) {
          console.error('Failed to verify center account ownership', err)
          setStatus('error')
        }
      }
    })()
    return () => {
      ignore = true
    }
  }, [centerId, accountId, attempt])

  if (status === 'verified') {
    return <Outlet />
  }

  return (
    <div className="min-h-screen px-6 py-10">
      <AppBreadCrumbs items={breadcrumbs} />
      {status === 'loading' ? (
        <div className="max-w-3xl mx-auto mt-6 p-6 text-zinc-600 dark:text-zinc-300">
          {tc('actions.loading')}
        </div>
      ) : status === 'mismatch' ? (
        <div
          role="alert"
          className="max-w-3xl mx-auto mt-6 rounded-lg border border-red-300 bg-red-50 p-6 text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300"
        >
          {t('errors.centerAccountMismatch')}
        </div>
      ) : (
        <div
          role="alert"
          className="max-w-3xl mx-auto mt-6 rounded-lg border border-red-300 bg-red-50 p-6 text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        >
          <span>{t('errors.verifyCenterOwnership')}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAttempt(prev => prev + 1)}
          >
            {t('buttons.retry')}
          </Button>
        </div>
      )}
    </div>
  )
}

export default CenterSavingsAccountGuard
