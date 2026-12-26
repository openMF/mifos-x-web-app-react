/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  TellerCashManagementApi,
  type PostTellersTellerIdCashiersCashierIdAllocateRequest,
  type PostTellersTellerIdCashiersCashierIdSettleRequest,
} from '@/fineract-api'
import {
  formatDate,
  inputToFineractDate,
  todayInputValue,
} from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'

import {
  apiErrorMessage,
  formatCurrencyOptionLabel,
  type CashierTxnPayload,
  type CashierTxnTemplate,
} from './types'

const tellersApi = new TellerCashManagementApi(getConfiguration())

type CashierVaultActionFormProps = {
  mode: 'allocate' | 'settle'
}

const CashierVaultActionForm = ({ mode }: CashierVaultActionFormProps) => {
  const { id, cashierId } = useParams<{ id: string; cashierId: string }>()
  const { t } = useTranslation(['organization', 'common'])
  const navigate = useNavigate()

  const [template, setTemplate] = useState<CashierTxnTemplate | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [txnDate, setTxnDate] = useState(todayInputValue())
  const [currencyCode, setCurrencyCode] = useState('')
  const [txnAmount, setTxnAmount] = useState('')
  const [txnNote, setTxnNote] = useState('')
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const submittingRef = useRef(false)
  const submitSeqRef = useRef(0)
  const tRef = useRef(t)
  tRef.current = t

  const isAllocate = mode === 'allocate'
  const title = isAllocate
    ? t('cashiers.vault.allocateCash')
    : t('cashiers.vault.settleCash')

  useEffect(() => {
    submitSeqRef.current += 1
    setTemplate(null)
    setLoadError(null)
    setSubmitError(null)
    setTxnDate(todayInputValue())
    setCurrencyCode('')
    setTxnAmount('')
    setTxnNote('')
    setSubmitting(false)
    submittingRef.current = false

    const tellerIdNum = Number(id)
    const cashierIdNum = Number(cashierId)
    if (
      !id ||
      !cashierId ||
      !Number.isInteger(tellerIdNum) ||
      tellerIdNum <= 0 ||
      !Number.isInteger(cashierIdNum) ||
      cashierIdNum <= 0
    ) {
      setLoading(false)
      setLoadError(tRef.current('cashiers.errors.load'))
      return
    }

    let cancelled = false
    setLoading(true)

    tellersApi
      .getCashierTxnTemplate(tellerIdNum, cashierIdNum)
      .then(res => {
        if (cancelled) return
        const data = (res.data ?? {}) as CashierTxnTemplate
        setTemplate(data)
        const currencies = (data.currencyOptions ?? []).filter(c =>
          Boolean(c.code)
        )
        if (currencies.length === 1 && currencies[0].code) {
          setCurrencyCode(currencies[0].code)
        }
      })
      .catch(err => {
        if (cancelled) return
        setLoadError(
          apiErrorMessage(
            err,
            tRef.current('cashiers.vault.errors.loadTemplate')
          )
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
      submitSeqRef.current += 1
    }
  }, [id, cashierId])

  const currencyOptions = (template?.currencyOptions ?? [])
    .filter((c): c is { code: string } & typeof c => Boolean(c.code))
    .map(c => ({
      id: c.code,
      name: formatCurrencyOptionLabel(c),
    }))

  const assignmentPeriod =
    template?.startDate || template?.endDate
      ? `${formatDate(template.startDate)} - ${formatDate(template.endDate)}`
      : '—'

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submittingRef.current || !id || !cashierId) return

    if (!txnDate) {
      setSubmitError(t('cashiers.vault.validation.dateRequired'))
      return
    }
    if (!currencyCode) {
      setSubmitError(t('cashiers.vault.validation.currencyRequired'))
      return
    }
    const parsedAmount = Number(txnAmount)
    if (
      !txnAmount.trim() ||
      !Number.isFinite(parsedAmount) ||
      parsedAmount <= 0
    ) {
      setSubmitError(t('cashiers.vault.validation.amountPositive'))
      return
    }
    if (!txnNote.trim()) {
      setSubmitError(t('cashiers.vault.validation.noteRequired'))
      return
    }

    const formattedDate = inputToFineractDate(txnDate)
    if (!formattedDate) {
      setSubmitError(t('cashiers.vault.validation.dateRequired'))
      return
    }

    const payload: CashierTxnPayload = {
      txnDate: formattedDate,
      currencyCode,
      txnAmount: parsedAmount,
      txnNote: txnNote.trim(),
      dateFormat: 'dd MMMM yyyy',
      locale: 'en',
    }

    const submitSeq = ++submitSeqRef.current
    submittingRef.current = true
    setSubmitting(true)
    setSubmitError(null)

    try {
      if (isAllocate) {
        await tellersApi.allocateCashToCashier(
          Number(id),
          Number(cashierId),
          payload as unknown as PostTellersTellerIdCashiersCashierIdAllocateRequest
        )
      } else {
        await tellersApi.settleCashFromCashier(
          Number(id),
          Number(cashierId),
          payload as unknown as PostTellersTellerIdCashiersCashierIdSettleRequest
        )
      }
      if (submitSeq !== submitSeqRef.current) return
      navigate(
        `/organization/tellers/${id}/cashiers/${cashierId}/transactions`,
        { state: { currencyCode } }
      )
    } catch (err) {
      if (submitSeq !== submitSeqRef.current) return
      setSubmitError(
        apiErrorMessage(
          err,
          isAllocate
            ? t('cashiers.vault.errors.allocate')
            : t('cashiers.vault.errors.settle')
        )
      )
    } finally {
      if (submitSeq === submitSeqRef.current) {
        submittingRef.current = false
        setSubmitting(false)
      }
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('title'), href: '/organization' },
          {
            label: t('cashiers.breadcrumbs.tellers'),
            href: '/organization/tellers',
          },
          {
            label: t('cashiers.title'),
            href: `/organization/tellers/${id}/cashiers`,
          },
          {
            label: template?.cashierName ?? cashierId ?? '',
            href: `/organization/tellers/${id}/cashiers/${cashierId}`,
            literal: true,
          },
          { label: title, current: true },
        ]}
      />

      {loadError && (
        <div
          role="alert"
          className="mb-6 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300 max-w-2xl mx-auto"
        >
          {loadError}
        </div>
      )}

      {loading && !loadError && (
        <div className="text-center text-sm text-zinc-500 py-10">
          {t('common:actions.loading')}
        </div>
      )}

      {template && (
        <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 p-8 shadow-sm max-w-2xl mx-auto">
          <h2 className="text-2xl font-semibold mb-6">{title}</h2>

          <form className="space-y-6" onSubmit={e => void handleSubmit(e)}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="vault-office">
                  {t('cashiers.vault.office')}
                </Label>
                <Input
                  id="vault-office"
                  value={template.officeName ?? ''}
                  disabled
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="vault-teller">
                  {t('cashiers.vault.tellerName')}
                </Label>
                <Input
                  id="vault-teller"
                  value={template.tellerName ?? ''}
                  disabled
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="vault-cashier">
                  {t('cashiers.fields.cashier')}
                </Label>
                <Input
                  id="vault-cashier"
                  value={template.cashierName ?? ''}
                  disabled
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="vault-period">
                  {t('cashiers.vault.assignmentPeriod')}
                </Label>
                <Input id="vault-period" value={assignmentPeriod} disabled />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="vault-date">{`${t('cashiers.vault.txnDate')}*`}</Label>
                <Input
                  id="vault-date"
                  type="date"
                  value={txnDate}
                  disabled={submitting}
                  onChange={e => {
                    setTxnDate(e.target.value)
                    setSubmitError(null)
                  }}
                />
              </div>

              <div className="space-y-2">
                <AppSelect
                  selectLabel={`${t('cashiers.vault.currency')}*`}
                  selectPlaceholder={
                    currencyOptions.length
                      ? t('cashiers.vault.selectCurrency')
                      : t('cashiers.vault.noCurrencies')
                  }
                  selectValue={currencyCode}
                  selectOnChange={val => {
                    setCurrencyCode(val)
                    setSubmitError(null)
                  }}
                  selectOptions={currencyOptions}
                  disabled={submitting || currencyOptions.length === 0}
                  selectClassname="w-full space-y-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="vault-amount">{`${t('cashiers.vault.amount')}*`}</Label>
                <Input
                  id="vault-amount"
                  type="number"
                  min="0"
                  step="any"
                  value={txnAmount}
                  disabled={submitting}
                  onChange={e => {
                    setTxnAmount(e.target.value)
                    setSubmitError(null)
                  }}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="vault-note">{`${t('cashiers.vault.notes')}*`}</Label>
                <Input
                  id="vault-note"
                  value={txnNote}
                  disabled={submitting}
                  onChange={e => {
                    setTxnNote(e.target.value)
                    setSubmitError(null)
                  }}
                />
              </div>
            </div>

            {submitError && (
              <div
                role="alert"
                className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
              >
                {submitError}
              </div>
            )}

            <div className="flex justify-center gap-4 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => navigate(`/organization/tellers/${id}/cashiers`)}
                className="cursor-pointer"
              >
                {t('common:actions.cancel')}
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className={
                  isAllocate
                    ? 'bg-[#1074b9] hover:bg-[#1074c9] text-white cursor-pointer'
                    : 'bg-amber-600 hover:bg-amber-700 text-white cursor-pointer'
                }
              >
                {submitting
                  ? t('common:actions.saving')
                  : isAllocate
                    ? t('cashiers.vault.allocateCash')
                    : t('cashiers.vault.settleCash')}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default CashierVaultActionForm
