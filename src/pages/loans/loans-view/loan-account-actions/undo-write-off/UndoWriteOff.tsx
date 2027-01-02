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
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { LoanTransactionsApi } from '@/fineract-api'
import { businessDateInputValue } from '@/lib/business-date'
import { inputToFineractDate } from '@/lib/date-utils'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  ErrorMessage,
  LoanActionLayout,
} from '@/pages/loans/loans-view/loan-view-components'
import { useLoanViewPath } from '@/pages/loans/loans-view/loan-view-shared'

const loanTransactionsApi = new LoanTransactionsApi(getConfiguration())

/** Undo Write-off for a written-off loan, as in the Angular web app */
const UndoWriteOff = () => {
  const { t } = useTranslation(['loans', 'common'])
  const navigate = useNavigate()
  const { loanId } = useParams()
  const loanViewPath = useLoanViewPath()

  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async () => {
    if (!loanId) return
    setSaving(true)
    setError(null)
    try {
      // Fineract dates the undo on the business date, as the Angular web app sends it
      const transactionDate = inputToFineractDate(
        await businessDateInputValue()
      )
      await loanTransactionsApi.executeLoanTransaction(
        Number(loanId),
        {
          transactionDate,
          transactionAmount: 0,
          note: note.trim() || undefined,
          dateFormat: 'dd MMMM yyyy',
          locale: 'en',
        },
        'undowriteoff'
      )
      navigate(loanViewPath())
    } catch (e) {
      console.error('undo write-off failed', e)
      setError(
        datatableErrorMessage(e) ?? t('loans:actionPages.errors.undoWriteOff')
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <LoanActionLayout title={t('loans:actionPages.titles.undoWriteOff')}>
      <p>{t('loans:actionPages.messages.undoWriteOffHint')}</p>

      <div className="space-y-2">
        <Label htmlFor="undo-write-off-note">
          {t('loans:actionPages.fields.note')}
        </Label>
        <Textarea
          id="undo-write-off-note"
          rows={3}
          value={note}
          onChange={e => setNote(e.target.value)}
        />
      </div>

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
          onClick={onSubmit}
          disabled={!loanId || saving}
        >
          {saving
            ? t('loans:delinquencyTags.submitting')
            : t('common:actions.submit')}
        </Button>
      </div>
    </LoanActionLayout>
  )
}

export default UndoWriteOff
