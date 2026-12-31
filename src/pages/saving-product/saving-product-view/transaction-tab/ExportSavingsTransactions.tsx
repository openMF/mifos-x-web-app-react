/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { businessDateInputValue } from '@/lib/business-date'
import { ErrorMessage } from '@/pages/loans/loans-view/loan-view-components'

import { useSavingsAccountPath } from '../../saving-account-actions/useSavingsAccountPath'
import { fetchPdfReport, usePdfUrl } from './savings-report'
import { useSavingsTransactionsContext } from './savings-transactions'

/** The account's transactions between two dates, as a PDF report. */
const ExportSavingsTransactions = () => {
  const { t } = useTranslation('savings')
  const navigate = useNavigate()
  const accountPath = useSavingsAccountPath()
  const { account, reload, loadFailed, isSameTarget } =
    useSavingsTransactionsContext()

  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [maxDate, setMaxDate] = useState('')
  const [running, setRunning] = useState(false)
  const [failed, setFailed] = useState(false)
  const [pdf, setPdf] = useState<Blob | null>(null)
  const url = usePdfUrl(pdf)

  useEffect(() => {
    let active = true
    businessDateInputValue().then(date => {
      if (active) setMaxDate(date)
    })
    return () => {
      active = false
    }
  }, [])

  const canSubmit = Boolean(
    account?.accountNo && fromDate && toDate && fromDate <= toDate
  )

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!canSubmit || running || isSameTarget?.() === false) return
    setRunning(true)
    setFailed(false)
    setPdf(null)
    try {
      setPdf(
        await fetchPdfReport('Client Saving Transactions', {
          R_startDate: fromDate,
          R_endDate: toDate,
          // the report looks the account up by its number, not its id
          R_savingsAccountId: String(account?.accountNo),
        })
      )
    } catch (err) {
      console.error('savings transactions report failed', err)
      setFailed(true)
    } finally {
      setRunning(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <h3 className="text-lg font-semibold">{t('transactions.exportTitle')}</h3>
      {/* the report needs the account number */}
      {!account && loadFailed && (
        <div role="alert" className="flex items-center gap-3">
          <div className="flex-1">
            <ErrorMessage>{t('transactions.accountLoadFailed')}</ErrorMessage>
          </div>
          <Button type="button" variant="outline" onClick={() => reload?.()}>
            {t('buttons.retry')}
          </Button>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="savings-export-from">
            {t('transactions.fromDate')}*
          </Label>
          <Input
            id="savings-export-from"
            type="date"
            max={toDate || maxDate}
            value={fromDate}
            onChange={e => setFromDate(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="savings-export-to">{t('transactions.toDate')}*</Label>
          <Input
            id="savings-export-to"
            type="date"
            min={fromDate}
            max={maxDate}
            value={toDate}
            onChange={e => setToDate(e.target.value)}
          />
        </div>
      </div>
      <div className="flex justify-end gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate(`${accountPath}/transactions`)}
        >
          {t('buttons.cancel')}
        </Button>
        <Button
          type="submit"
          className="bg-[#0e77b7] hover:bg-[#0662a3]"
          disabled={!canSubmit || running}
        >
          {t('transactions.generateReport')}
        </Button>
      </div>
      {failed && (
        <div role="alert">
          <ErrorMessage>{t('transactions.exportFailed')}</ErrorMessage>
        </div>
      )}
      {url && (
        <iframe
          title={t('transactions.exportTitle')}
          src={url}
          className="h-[750px] w-full border-0"
        />
      )}
    </form>
  )
}

export default ExportSavingsTransactions
