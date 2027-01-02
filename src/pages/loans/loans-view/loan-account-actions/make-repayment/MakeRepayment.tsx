/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useAccountBreadcrumbs } from '@/components/custom/breadcrumbs/accountBreadcrumbs'
import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'

import {
  LoanTransactionsApi,
  type GetLoansLoanIdTransactionsTemplateResponse,
  type PostLoansLoanIdTransactionsRequest,
} from '@/fineract-api'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { getConfiguration } from '@/lib/fineract-openapi'

const loanTransactionsApi = new LoanTransactionsApi(getConfiguration())

// tiny date helpers
const toInputDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const toFineractDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(n => parseInt(n, 10))
  const months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ]
  return `${String(d).padStart(2, '0')} ${months[(m || 1) - 1]} ${y}`
}

type PaymentType = { id: number; name: string }

/** Loan transaction commands that share this page (template and transaction use the same command). */
export type RepaymentCommand =
  | 'repayment'
  | 'goodwillCredit'
  | 'interestPaymentWaiver'
  | 'payoutRefund'
  | 'merchantIssuedRefund'
  | 'creditBalanceRefund'
  | 'recoverypayment'

const TITLES = {
  repayment: 'loans:makeRepayment',
  goodwillCredit: 'loans:goodwillCredit',
  interestPaymentWaiver: 'loans:interestPaymentWaiver',
  payoutRefund: 'loans:payoutRefund',
  merchantIssuedRefund: 'loans:merchantIssuedRefund',
  creditBalanceRefund: 'loans:actionPages.titles.creditBalanceRefund',
  recoverypayment: 'loans:actionPages.titles.recoveryPayment',
} as const satisfies Record<RepaymentCommand, string>

interface MakeRepaymentProps {
  command?: RepaymentCommand
  /** Start the amount at the one the template suggests (the overpaid or written-off amount) */
  prefillAmount?: boolean
  /** Credit Balance Refund takes no payment type, as in the Angular web app */
  showPaymentType?: boolean
}

const MakeRepayment = ({
  command = 'repayment',
  prefillAmount = false,
  showPaymentType = true,
}: MakeRepaymentProps) => {
  const { t } = useTranslation(['loans', 'common'])
  const title = t(TITLES[command])
  const breadcrumbs = useAccountBreadcrumbs({ actionLabel: title })
  const navigate = useNavigate()
  const { clientId, groupId, loanId } = useParams()

  // simple form state
  const [transactionDate, setTransactionDate] = useState(toInputDate())
  const [amount, setAmount] = useState('')
  const [externalId, setExternalId] = useState('')
  const [paymentTypeId, setPaymentTypeId] = useState('')
  const [note, setNote] = useState('')

  // optional payment details
  const [showPaymentDetails, setShowPaymentDetails] = useState(false)
  const [accountNumber, setAccountNumber] = useState('')
  const [checkNumber, setCheckNumber] = useState('')
  const [routingCode, setRoutingCode] = useState('')
  const [receiptNumber, setReceiptNumber] = useState('')
  const [bankNumber, setBankNumber] = useState('')

  // template bits
  const [currencyCode, setCurrencyCode] = useState('USD')
  const [paymentTypes, setPaymentTypes] = useState<PaymentType[]>([])
  const [principal, setPrincipal] = useState(0)
  const [interest, setInterest] = useState(0)
  const [fees, setFees] = useState(0)
  const [penalties, setPenalties] = useState(0)

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // load repayment template
  const loadTemplate = useCallback(
    async (isoDate: string) => {
      if (!loanId) return
      try {
        const res = await loanTransactionsApi.retrieveTransactionTemplate(
          Number(loanId),
          command,
          'dd MMMM yyyy',
          toFineractDate(isoDate) as unknown as object,
          'en'
        )
        const tpl: GetLoansLoanIdTransactionsTemplateResponse = res.data ?? {}
        setCurrencyCode(tpl.currency?.code ?? 'USD')
        setPaymentTypes(
          (tpl.paymentTypeOptions ?? []).map(p => ({
            id: p.id ?? 0,
            name: p.name ?? '',
          }))
        )
        setPrincipal(tpl.principalPortion ?? 0)
        setInterest(tpl.interestPortion ?? 0)
        setFees(tpl.feeChargesPortion ?? 0)
        setPenalties(tpl.penaltyChargesPortion ?? 0)
        // keep an amount the user already typed
        if (prefillAmount && tpl.amount != null) {
          setAmount(prev => prev || String(tpl.amount))
        }
      } catch (e) {
        setPaymentTypes([])
        setPrincipal(0)
        setInterest(0)
        setFees(0)
        setPenalties(0)
        console.error('repayment template failed', e)
      }
    },
    [loanId, command, prefillAmount]
  )

  useEffect(() => {
    loadTemplate(transactionDate)
  }, [loadTemplate, transactionDate])

  const canSubmit = Boolean(loanId && Number(amount) > 0 && transactionDate)

  const showPaymentFields = showPaymentType && showPaymentDetails

  const onSubmit = async () => {
    if (!loanId || !canSubmit) return
    setSaving(true)
    setError(null)
    try {
      const payload: PostLoansLoanIdTransactionsRequest = {
        dateFormat: 'dd MMMM yyyy',
        locale: 'en',
        transactionDate: toFineractDate(transactionDate),
        transactionAmount: Number(amount),
        paymentTypeId:
          showPaymentType && paymentTypeId ? Number(paymentTypeId) : undefined,
        externalId: externalId || undefined,
        note: note || undefined,
        accountNumber: showPaymentFields
          ? accountNumber || undefined
          : undefined,
        checkNumber: showPaymentFields ? checkNumber || undefined : undefined,
        routingCode: showPaymentFields ? routingCode || undefined : undefined,
        receiptNumber: showPaymentFields
          ? receiptNumber || undefined
          : undefined,
        bankNumber: showPaymentFields ? bankNumber || undefined : undefined,
      }

      await loanTransactionsApi.executeLoanTransaction(
        Number(loanId),
        payload,
        command
      )

      // A client's loan has no account view yet, so go back to the client.
      navigate(
        groupId
          ? `/groups/${groupId}/loans-accounts/${loanId}/general`
          : `/clients/${clientId}/general`
      )
    } catch (e) {
      console.error('repayment failed', e)
      setError(
        datatableErrorMessage(e) ??
          t('loans:actionPages.errors.actionFailed', { action: title })
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen px-6 py-10">
      <AppBreadCrumbs items={breadcrumbs} />

      <div className="bg-white dark:bg-zinc-800 shadow-md rounded-lg p-8 max-w-3xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">{title}</h2>

        <div className="space-y-6">
          {/* date */}
          <div className="space-y-2">
            <Label>{t('loans:actionPages.fields.transactionDate')}*</Label>
            <Input
              type="date"
              value={transactionDate}
              onChange={e => setTransactionDate(e.target.value)}
            />
          </div>

          {principal + interest + fees + penalties > 0 && (
            <div className="grid grid-cols-2 gap-y-2">
              <div className="font-medium">{t('loans:list.principal')}</div>
              <div className="text-right">{principal}</div>
              <div className="font-medium">{t('loans:dashboard.interest')}</div>
              <div className="text-right">{interest}</div>
              <div className="font-medium">
                {t('loans:actionPages.fields.fees')}
              </div>
              <div className="text-right">{fees}</div>
              <div className="font-medium">
                {t('loans:actionPages.fields.penalties')}
              </div>
              <div className="text-right">{penalties}</div>
            </div>
          )}

          {/* amount */}
          <div className="space-y-2">
            <Label>{t('loans:actionPages.fields.transactionAmount')}*</Label>
            <div className="flex items-center gap-2">
              <div className="px-3 py-2 rounded-md bg-zinc-100 dark:bg-zinc-700 text-sm">
                {currencyCode}
              </div>
              <Input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="0.00"
                value={amount}
                onChange={e => setAmount(e.target.value)}
              />
            </div>
          </div>

          {/* external id */}
          <div className="space-y-2">
            <Label>{t('loans:list.fields.externalId')}</Label>
            <Input
              value={externalId}
              onChange={e => setExternalId(e.target.value)}
            />
          </div>

          {showPaymentType && (
            <>
              {/* payment type */}
              <div className="space-y-2">
                <Label>{t('loans:actionPages.fields.paymentType')}</Label>
                <AppSelect
                  selectLabel=""
                  selectValue={paymentTypeId}
                  selectOnChange={setPaymentTypeId}
                  selectPlaceholder={t(
                    'loans:actionPages.placeholders.selectPaymentType'
                  )}
                  selectOptions={paymentTypes.map(p => ({
                    id: p.id,
                    name: p.name,
                  }))}
                  selectClassname="w-full"
                />
              </div>

              {/* optional payment details */}
              <div className="flex items-center gap-3 pt-2">
                <input
                  id="toggle-details"
                  type="checkbox"
                  checked={showPaymentDetails}
                  onChange={e => setShowPaymentDetails(e.target.checked)}
                />
                <Label
                  htmlFor="toggle-details"
                  className={showPaymentDetails ? 'text-rose-500' : ''}
                >
                  {t('loans:actionPages.buttons.showPaymentDetails')}
                </Label>
              </div>

              {showPaymentDetails && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label>{t('loans:actionPages.fields.accountNumber')}</Label>
                    <Input
                      value={accountNumber}
                      onChange={e => setAccountNumber(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label>{t('loans:actionPages.fields.chequeNumber')}</Label>
                    <Input
                      value={checkNumber}
                      onChange={e => setCheckNumber(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label>{t('loans:actionPages.fields.routingCode')}</Label>
                    <Input
                      value={routingCode}
                      onChange={e => setRoutingCode(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label>{t('loans:actionPages.fields.receiptNumber')}</Label>
                    <Input
                      value={receiptNumber}
                      onChange={e => setReceiptNumber(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label>{t('loans:actionPages.fields.bankNumber')}</Label>
                    <Input
                      value={bankNumber}
                      onChange={e => setBankNumber(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </>
          )}

          {/* note */}
          <div className="space-y-2">
            <Label>{t('loans:actionPages.fields.note')}</Label>
            <textarea
              rows={3}
              className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2"
              value={note}
              onChange={e => setNote(e.target.value)}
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
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
              disabled={!canSubmit || saving}
              onClick={onSubmit}
            >
              {saving
                ? t('loans:delinquencyTags.submitting')
                : t('common:actions.submit')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default MakeRepayment
