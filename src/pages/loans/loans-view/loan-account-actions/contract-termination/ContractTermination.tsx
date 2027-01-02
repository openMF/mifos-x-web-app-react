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

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  LoansApi,
  LoanTransactionsApi,
  type GetLoansLoanIdTransactionsTemplateResponse,
} from '@/fineract-api'
import fineract from '@/lib/axios'
import { useBusinessDateState } from '@/lib/business-date'
import { dateArrayToInputValue, inputToFineractDate } from '@/lib/date-utils'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  ErrorMessage,
  LoanActionLayout,
} from '@/pages/loans/loans-view/loan-view-components'
import {
  formatAmount,
  useLoanViewPath,
} from '@/pages/loans/loans-view/loan-view-shared'

const loansApi = new LoansApi(getConfiguration())
const loanTransactionsApi = new LoanTransactionsApi(getConfiguration())

/** The day before yyyy-MM-dd, as yyyy-MM-dd */
const dayBefore = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, m - 1, d - 1)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/**
 * Contract Termination: ends the loan contract on the chosen date and shows
 * what is due on it, like the Angular web app.
 */
const ContractTermination = () => {
  const { t } = useTranslation(['loans', 'common'])
  const navigate = useNavigate()
  const { loanId } = useParams()
  const loanViewPath = useLoanViewPath()

  // the backend only accepts the business date or a later date before maturity
  const [businessDate] = useBusinessDateState()
  const [transactionDate, setTransactionDate] = useState('')
  const [maturityDate, setMaturityDate] = useState('')
  const [externalId, setExternalId] = useState('')
  const [note, setNote] = useState('')

  const [preview, setPreview] =
    useState<GetLoansLoanIdTransactionsTemplateResponse | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (businessDate) setTransactionDate(prev => prev || businessDate)
  }, [businessDate])

  // the maturity date bounds the termination date
  useEffect(() => {
    if (!loanId) return
    let cancelled = false
    loansApi
      .retrieveLoan(Number(loanId))
      .then(res => {
        if (cancelled) return
        const maturity = (
          res.data.timeline as { actualMaturityDate?: number[] } | undefined
        )?.actualMaturityDate
        setMaturityDate(dateArrayToInputValue(maturity))
      })
      .catch(e => console.error('loan load failed', e))
    return () => {
      cancelled = true
    }
  }, [loanId])

  // what is due on the chosen date
  useEffect(() => {
    if (!loanId || !transactionDate) return
    let cancelled = false
    setPreview(null)
    loanTransactionsApi
      .retrieveTransactionTemplate(
        Number(loanId),
        'contractTermination',
        'dd MMMM yyyy',
        inputToFineractDate(transactionDate) as unknown as object,
        'en'
      )
      .then(res => {
        if (!cancelled) setPreview(res.data ?? null)
      })
      .catch(e => {
        if (cancelled) return
        console.error('contract termination template failed', e)
        setError(
          datatableErrorMessage(e) ??
            i18next.t('loans:actionPages.errors.loadDueAmounts')
        )
      })
    return () => {
      cancelled = true
    }
  }, [loanId, transactionDate])

  // terminating on the business date stays allowed after maturity
  const lastAllowedDate = maturityDate ? dayBefore(maturityDate) : ''
  const maxDate =
    lastAllowedDate && businessDate && lastAllowedDate < businessDate
      ? businessDate
      : lastAllowedDate || undefined
  // the date input's min and max don't stop a typed date, so check it here
  const dateInRange =
    Boolean(transactionDate) &&
    (!businessDate || transactionDate >= businessDate) &&
    (!maxDate || transactionDate <= maxDate)

  const onSubmit = async () => {
    if (!loanId || !dateInRange) return
    setSaving(true)
    setError(null)
    try {
      await fineract.post(`v1/loans/${loanId}?command=contractTermination`, {
        transactionDate: inputToFineractDate(transactionDate),
        externalId: externalId.trim() || undefined,
        note: note.trim() || undefined,
        dateFormat: 'dd MMMM yyyy',
        locale: 'en',
      })
      navigate(loanViewPath())
    } catch (e) {
      console.error('contract termination failed', e)
      setError(
        datatableErrorMessage(e) ??
          t('loans:actionPages.errors.contractTermination')
      )
    } finally {
      setSaving(false)
    }
  }

  const currency = preview?.currency?.code ?? ''

  return (
    <LoanActionLayout title={t('loans:contractTermination')}>
      <div className="space-y-2">
        <Label htmlFor="termination-date">
          {t('loans:actionPages.fields.transactionDate')}*
        </Label>
        <Input
          id="termination-date"
          type="date"
          value={transactionDate}
          min={businessDate || undefined}
          max={maxDate}
          onChange={e => {
            setError(null)
            setTransactionDate(e.target.value)
          }}
        />
        {transactionDate && !dateInRange && (
          <p className="text-sm text-red-600">
            {t('loans:actionPages.messages.terminationDateRange')}
          </p>
        )}
      </div>

      {preview && (
        <div className="grid grid-cols-2 gap-y-2 rounded-md border border-zinc-200 dark:border-zinc-700 p-4">
          <div className="font-medium">{t('loans:list.principal')}</div>
          <div className="text-right">
            {currency} {formatAmount(preview.principalPortion)}
          </div>
          <div className="font-medium">{t('loans:dashboard.interest')}</div>
          <div className="text-right">
            {currency} {formatAmount(preview.interestPortion)}
          </div>
          <div className="font-medium">
            {t('loans:actionPages.fields.fees')}
          </div>
          <div className="text-right">
            {currency} {formatAmount(preview.feeChargesPortion)}
          </div>
          <div className="font-medium">
            {t('loans:actionPages.fields.penalties')}
          </div>
          <div className="text-right">
            {currency} {formatAmount(preview.penaltyChargesPortion)}
          </div>
          <div className="font-semibold">
            {t('loans:actionPages.fields.total')}
          </div>
          <div className="text-right font-semibold">
            {currency} {formatAmount(preview.amount)}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="termination-external-id">
          {t('loans:list.fields.externalId')}
        </Label>
        <Input
          id="termination-external-id"
          value={externalId}
          onChange={e => setExternalId(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="termination-note">
          {t('loans:actionPages.fields.note')}
        </Label>
        <Textarea
          id="termination-note"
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
          disabled={!loanId || !dateInRange || saving}
        >
          {saving
            ? t('loans:delinquencyTags.submitting')
            : t('common:actions.submit')}
        </Button>
      </div>
    </LoanActionLayout>
  )
}

export default ContractTermination
