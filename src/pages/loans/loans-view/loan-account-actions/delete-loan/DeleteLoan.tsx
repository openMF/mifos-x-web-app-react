/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import i18next from 'i18next'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useAccountBreadcrumbs } from '@/components/custom/breadcrumbs/accountBreadcrumbs'
import { Button } from '@/components/ui/button'
import { LoansApi, type GetLoansLoanIdResponse } from '@/fineract-api'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { getConfiguration } from '@/lib/fineract-openapi'

const loansApi = new LoansApi(getConfiguration())

const DeleteLoan = () => {
  const { t } = useTranslation(['loans', 'common'])
  const breadcrumbs = useAccountBreadcrumbs({
    actionLabel: t('common:actions.delete'),
  })
  const navigate = useNavigate()
  const { loanId, clientId, groupId } = useParams()

  const [loan, setLoan] = useState<GetLoansLoanIdResponse | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // load the loan to show its account number
  useEffect(() => {
    if (!loanId) return
    let cancelled = false

    // clear the old loan so its account number never shows for another loan
    setLoan(null)
    setError(null)
    loansApi
      .retrieveLoan(Number(loanId))
      .then(res => {
        if (!cancelled) setLoan(res.data)
      })
      .catch(e => {
        if (cancelled) return
        console.error('loan load failed', e)
        setError(
          datatableErrorMessage(e) ??
            i18next.t('loans:actionPages.errors.loadLoan')
        )
      })

    return () => {
      cancelled = true
    }
  }, [loanId])

  // the loan is gone after deleting, so go back to the client or group page it was opened from
  const ownerPage = groupId
    ? `/groups/${groupId}/general`
    : clientId
      ? `/clients/${clientId}/general`
      : null

  const onDelete = async () => {
    if (!loanId || !ownerPage) return

    setDeleting(true)
    setError(null)
    try {
      await loansApi.deleteLoanApplication(Number(loanId))
      navigate(ownerPage, { replace: true })
    } catch (e) {
      console.error('delete failed', e)
      setError(datatableErrorMessage(e) ?? t('loans:actionPages.errors.delete'))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 bg-gray-50 dark:bg-zinc-900">
      {/* breadcrumbs */}
      <AppBreadCrumbs items={breadcrumbs} />

      {/* confirm card */}
      <div className="bg-white dark:bg-zinc-800 shadow-md rounded-lg p-8 max-w-2xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">
          {t('common:actions.delete')}
        </h2>

        <div className="space-y-6">
          <p>
            {loan?.accountNo
              ? t('loans:actionPages.messages.deleteConfirmAccount', {
                  account: loan.accountNo,
                })
              : t('loans:actionPages.messages.deleteConfirm')}
          </p>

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
              disabled={deleting}
            >
              {t('common:actions.cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={onDelete}
              disabled={!ownerPage || deleting}
            >
              {t('common:actions.delete')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default DeleteLoan
