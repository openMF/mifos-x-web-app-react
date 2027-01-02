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

import { Button } from '@/components/ui/button'
import fineract from '@/lib/axios'
import { datatableErrorMessage } from '@/lib/datatables-api'
import {
  ErrorMessage,
  LoanActionLayout,
} from '@/pages/loans/loans-view/loan-view-components'
import { useLoanViewPath } from '@/pages/loans/loans-view/loan-view-shared'

/**
 * Recover From Guarantor: takes the overdue amount from the guarantors'
 * held funds, like the confirm dialog of the Angular web app.
 */
const RecoverFromGuarantor = () => {
  const { t } = useTranslation(['loans', 'common'])
  const navigate = useNavigate()
  const { loanId } = useParams()
  const loanViewPath = useLoanViewPath()

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const onConfirm = async () => {
    if (!loanId) return
    setSaving(true)
    setError(null)
    try {
      await fineract.post(`v1/loans/${loanId}?command=recoverGuarantees`, {})
      navigate(loanViewPath('transactions'))
    } catch (e) {
      console.error('recover from guarantor failed', e)
      setError(
        datatableErrorMessage(e) ?? t('loans:actionPages.errors.recover')
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <LoanActionLayout
      title={t('loans:actionPages.titles.recoverFromGuarantor')}
    >
      <p>{t('loans:actionPages.messages.recoverConfirm')}</p>

      {error && <ErrorMessage>{error}</ErrorMessage>}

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
          type="button"
          className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
          onClick={onConfirm}
          disabled={!loanId || saving}
        >
          {saving
            ? t('loans:actionPages.buttons.recovering')
            : t('loans:delinquencyTags.confirm')}
        </Button>
      </div>
    </LoanActionLayout>
  )
}

export default RecoverFromGuarantor
