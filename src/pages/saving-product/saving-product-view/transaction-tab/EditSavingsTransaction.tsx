/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'

import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { businessDateInputValue } from '@/lib/business-date'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { SavingsAccountApi } from '@/fineract-api'
import { ErrorMessage } from '@/pages/loans/loans-view/loan-view-components'

import { useSavingsAccountPath } from '../../saving-account-actions/useSavingsAccountPath'
import {
  canEditTransaction,
  fetchSavingsTransaction,
  isPendingApproval,
  runTransactionCommand,
  transactionDateInputValue,
  useSavingsTransactionsContext,
} from './savings-transactions'

const savingsApi = new SavingsAccountApi(getConfiguration())

const PAYMENT_FIELDS = [
  'accountNumber',
  'checkNumber',
  'routingCode',
  'receiptNumber',
  'bankNumber',
] as const

type FormValues = Record<(typeof PAYMENT_FIELDS)[number], string> & {
  transactionDate: string
  transactionAmount: string
  paymentTypeId: string
}

const TransactionForm = ({
  accountId,
  transactionId,
}: {
  accountId: number
  transactionId: number
}) => {
  const { t } = useTranslation('savings')
  const navigate = useNavigate()
  const accountPath = useSavingsAccountPath()
  const { reload, isSameTarget } = useSavingsTransactionsContext()

  const [state, setState] = useState<
    'loading' | 'ready' | 'loadFailed' | 'notEditable'
  >('loading')
  const [attempt, setAttempt] = useState(0)
  const [values, setValues] = useState<FormValues | null>(null)
  const [currencyCode, setCurrencyCode] = useState('')
  const [paymentTypes, setPaymentTypes] = useState<
    Array<{ id: string; name: string }>
  >([])
  const [showPaymentDetails, setShowPaymentDetails] = useState(false)
  const [maxDate, setMaxDate] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setState('loading')
    Promise.all([
      fetchSavingsTransaction(accountId, transactionId, true),
      savingsApi.retrieveOne25(accountId),
      businessDateInputValue(),
    ])
      .then(([transaction, account, today]) => {
        if (!active) return
        if (
          !canEditTransaction(transaction, Boolean(account.data.status?.active))
        ) {
          setState('notEditable')
          return
        }
        const payment = transaction.paymentDetailData
        setValues({
          transactionDate: transactionDateInputValue(transaction.date),
          transactionAmount: String(transaction.amount ?? ''),
          paymentTypeId: String(payment?.paymentType?.id ?? ''),
          accountNumber: payment?.accountNumber ?? '',
          checkNumber: payment?.checkNumber ?? '',
          routingCode: payment?.routingCode ?? '',
          receiptNumber: payment?.receiptNumber ?? '',
          bankNumber: payment?.bankNumber ?? '',
        })
        setShowPaymentDetails(PAYMENT_FIELDS.some(field => payment?.[field]))
        setCurrencyCode(transaction.currency?.code ?? '')
        setPaymentTypes(
          (transaction.paymentTypeOptions ?? []).map(p => ({
            id: String(p.id ?? ''),
            name: p.name ?? '',
          }))
        )
        setMaxDate(today)
        setState('ready')
      })
      .catch(e => {
        console.error('Failed to load the savings transaction', e)
        if (active) setState('loadFailed')
      })
    return () => {
      active = false
    }
  }, [accountId, transactionId, attempt])

  const listPath = `${accountPath}/transactions`
  const viewPath = `${listPath}/${transactionId}`

  if (state === 'loading') return <p>{t('transactions.loading')}</p>
  if (state !== 'ready' || !values) {
    return (
      <div role="alert" className="space-y-4">
        <ErrorMessage>
          {state === 'notEditable'
            ? t('transactions.notEditable')
            : t('transactions.loadOneFailed')}
        </ErrorMessage>
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => navigate(listPath)}>
            {t('transactions.back')}
          </Button>
          {state === 'loadFailed' && (
            <Button variant="outline" onClick={() => setAttempt(n => n + 1)}>
              {t('buttons.retry')}
            </Button>
          )}
        </div>
      </div>
    )
  }

  const update = (patch: Partial<FormValues>) => {
    setValues(prev => prev && { ...prev, ...patch })
    setError(null)
  }

  // Fineract refuses an edit without a payment type, also for a transaction
  // that was made without one.
  const canSubmit = Boolean(
    values.transactionDate &&
    Number(values.transactionAmount) > 0 &&
    values.paymentTypeId
  )

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!canSubmit || saving) return
    // the view then closes this form and says why
    if (isSameTarget?.() === false) return
    setSaving(true)
    setError(null)
    try {
      // Fineract replaces the transaction, so the payment details are sent
      // even while their fields are hidden; otherwise they would be lost.
      const payload: Record<string, unknown> = {
        transactionDate: values.transactionDate,
        transactionAmount: Number(values.transactionAmount),
        dateFormat: 'yyyy-MM-dd',
        locale: 'en',
        paymentTypeId: Number(values.paymentTypeId),
      }
      for (const field of PAYMENT_FIELDS) {
        if (values[field].trim()) payload[field] = values[field].trim()
      }
      const response = await runTransactionCommand(
        accountId,
        transactionId,
        'modify',
        payload
      )
      reload?.()
      if (isPendingApproval(response)) {
        toast.info(t('transactions.sentForApproval'))
        navigate(viewPath)
        return
      }
      // The edited transaction is reversed and a new one takes its place.
      const newId = (response as { resourceId?: number } | null)?.resourceId
      navigate(newId ? `${listPath}/${newId}` : listPath)
    } catch (err) {
      console.error('savings transaction modify failed', err)
      setError(datatableErrorMessage(err) ?? t('errors.failed'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-3xl space-y-6">
      <h3 className="text-lg font-semibold">
        {t('transactions.editTitle', { id: transactionId })}
      </h3>

      <div className="space-y-2">
        <Label htmlFor="savings-transaction-date">
          {t('fields.transactionDate')}*
        </Label>
        <Input
          id="savings-transaction-date"
          type="date"
          max={maxDate}
          value={values.transactionDate}
          onChange={e => update({ transactionDate: e.target.value })}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="savings-transaction-amount">
          {t('fields.amount')}*
        </Label>
        <div className="flex items-center gap-2">
          {currencyCode && (
            <div className="rounded-md bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-700">
              {currencyCode}
            </div>
          )}
          <Input
            id="savings-transaction-amount"
            type="number"
            min="0"
            step="any"
            value={values.transactionAmount}
            onChange={e => update({ transactionAmount: e.target.value })}
          />
        </div>
      </div>

      <AppSelect
        selectLabel={`${t('fields.paymentType')}*`}
        selectValue={values.paymentTypeId}
        selectOnChange={paymentTypeId => update({ paymentTypeId })}
        selectPlaceholder={t('fields.paymentTypePlaceholder')}
        selectOptions={paymentTypes}
        selectClassname="w-full space-y-2"
      />

      <div className="flex items-center gap-3">
        <Checkbox
          id="savings-transaction-payment-details"
          checked={showPaymentDetails}
          onCheckedChange={v => setShowPaymentDetails(v === true)}
        />
        <Label htmlFor="savings-transaction-payment-details">
          {t('transactions.showPaymentDetails')}
        </Label>
      </div>

      {showPaymentDetails && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {PAYMENT_FIELDS.map(field => (
            <div key={field} className="space-y-2">
              <Label htmlFor={`savings-transaction-${field}`}>
                {t(`transactions.payment.${field}`)}
              </Label>
              <Input
                id={`savings-transaction-${field}`}
                value={values[field]}
                onChange={e => update({ [field]: e.target.value })}
              />
            </div>
          ))}
        </div>
      )}

      {error && (
        <div role="alert">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}

      <div className="flex justify-end gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={saving}
          onClick={() => navigate(viewPath)}
        >
          {t('buttons.cancel')}
        </Button>
        <Button
          type="submit"
          className="bg-[#0e77b7] hover:bg-[#0662a3]"
          disabled={!canSubmit || saving}
        >
          {t('buttons.submit')}
        </Button>
      </div>
    </form>
  )
}

const EditSavingsTransaction = () => {
  const { accountId, transactionId } = useParams()
  return (
    <TransactionForm
      key={`${accountId}-${transactionId}`}
      accountId={Number(accountId)}
      transactionId={Number(transactionId)}
    />
  )
}

export default EditSavingsTransaction
