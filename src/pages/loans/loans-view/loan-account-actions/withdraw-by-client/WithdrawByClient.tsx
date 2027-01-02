/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useAccountBreadcrumbs } from '@/components/custom/breadcrumbs/accountBreadcrumbs'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { LoansApi } from '@/fineract-api'
import { useBusinessDateState } from '@/lib/business-date'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { getConfiguration } from '@/lib/fineract-openapi'

const loansApi = new LoansApi(getConfiguration())

const WithdrawByClient = () => {
  const { t } = useTranslation(['loans', 'common'])
  const breadcrumbs = useAccountBreadcrumbs({
    actionLabel: t('loans:actionPages.titles.withdrawnByClient'),
  })
  const navigate = useNavigate()
  const { loanId } = useParams()

  // form state, the date starts as the business date like the Angular web app
  const [withdrawnOn, setWithdrawnOn] = useBusinessDateState()
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // validation
  const canSubmit = Boolean(withdrawnOn)

  // handle submit
  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit || !loanId) return

    setSaving(true)
    setError(null)
    try {
      await loansApi.stateTransitions(
        Number(loanId),
        {
          locale: 'en',
          dateFormat: 'yyyy-MM-dd',
          withdrawnOnDate: withdrawnOn,
          note: note || undefined,
        } as Record<string, unknown>,
        'withdrawnByApplicant'
      )
      navigate(-1)
    } catch (e) {
      console.error('withdraw failed', e)
      setError(
        datatableErrorMessage(e) ?? t('loans:actionPages.errors.withdraw')
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 bg-gray-50 dark:bg-zinc-900">
      {/* breadcrumbs */}
      <AppBreadCrumbs items={breadcrumbs} />

      {/* form card */}
      <div className="bg-white dark:bg-zinc-800 shadow-md rounded-lg p-8 max-w-2xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">
          {t('loans:actionPages.titles.withdrawnByClient')}
        </h2>

        <form onSubmit={onSubmit} className="space-y-6">
          {/* withdrawn on */}
          <div className="w-full space-y-2">
            <Label>{t('loans:actionPages.fields.withdrawnOn')}*</Label>
            <Input
              type="date"
              value={withdrawnOn}
              onChange={e => {
                setWithdrawnOn(e.target.value)
                setError(null)
              }}
            />
          </div>

          {/* note */}
          <div className="w-full space-y-2">
            <Label>{t('loans:actionPages.fields.note')}</Label>
            <Input
              value={note}
              onChange={e => {
                setNote(e.target.value)
                setError(null)
              }}
            />
          </div>

          {error && (
            <div className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300">
              {error}
            </div>
          )}

          {/* actions */}
          <div className="flex gap-4 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate(-1)}
              disabled={saving}
            >
              {t('common:actions.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={!canSubmit || saving}
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
            >
              {t('common:actions.submit')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default WithdrawByClient
