/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import type { RouteSuccessState } from '@/components/custom/route-success-message/RouteSuccessMessage'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  ClientChargesApi,
  type GetClientsChargesPageItems,
} from '@/fineract-api'
import { currentBusinessDate } from '@/lib/business-date'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { todayInputValue } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import { captureTarget } from '@/lib/http-client'
import {
  boundTo,
  signedInElsewhere as targetChanged,
} from '@/lib/request-target'
import { routeId } from '@/lib/route-id'
import { isPendingApproval } from '@/lib/maker-checker'
import { canPayCharge } from '../view-charge/charge-actions'
import BadChargeLink from '../BadChargeLink'
import { payChargeAmountError } from './pay-charge-validation'
import {
  markAnswered,
  markSending,
  markUnconfirmed,
  paymentAttempt,
  paymentKey,
  readShown,
  startRead,
  usePaymentState,
} from './payments-in-flight'

const chargesApi = new ClientChargesApi(getConfiguration())

const outstanding = (charge: GetClientsChargesPageItems) =>
  charge.amountOutstanding !== undefined ? String(charge.amountOutstanding) : ''

const figuresChanged = (
  before: GetClientsChargesPageItems,
  after: GetClientsChargesPageItems
) =>
  after.amountOutstanding !== before.amountOutstanding ||
  after.amountPaid !== before.amountPaid

/**
 * Pays a client charge (POST /clients/{clientId}/charges/{chargeId}?command=paycharge),
 * like the Angular web app's Pay Charge page. The amount starts as what is
 * still outstanding and the date as the business date, which is also the
 * latest date allowed.
 *
 * Each client and charge gets a fresh page (the `key` below), so nothing on
 * the page can belong to another charge. What has to outlive the page, a
 * payment that Fineract hasn't settled, is kept per charge in
 * payments-in-flight.
 */
const PayClientCharge = () => {
  const { clientId, chargeId } = useParams<{
    clientId: string
    chargeId: string
  }>()
  if (!clientId || !chargeId) return null
  // the numbers the API is sent, or nothing is sent at all
  const clientNo = routeId(clientId)
  const chargeNo = routeId(chargeId)
  if (clientNo === undefined || chargeNo === undefined) return <BadChargeLink />
  return (
    <PayChargePage
      key={`${clientNo}:${chargeNo}`}
      clientId={clientNo}
      chargeId={chargeNo}
    />
  )
}

const PayChargePage = ({
  clientId,
  chargeId,
}: {
  clientId: number
  chargeId: number
}) => {
  const navigate = useNavigate()
  const { t } = useTranslation('clients')
  const { t: tc } = useTranslation('common')
  // the server and tenant this visit reads from and pays in
  const [target] = useState(captureTarget)
  // the charge's record, for that server and tenant
  const key = paymentKey(target, clientId, chargeId)
  // true once another tab has signed in to another tenant or server, so
  // the next request would go there and not where this charge came from
  const signedInElsewhere = useCallback(() => targetChanged(target), [target])
  // the charge's unsettled payment, if any, from this or an earlier visit
  const payment = usePaymentState(key)

  const [charge, setCharge] = useState<GetClientsChargesPageItems>()
  const [isLoading, setIsLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [amount, setAmount] = useState('')
  const [transactionDate, setTransactionDate] = useState('')
  const [maxDate, setMaxDate] = useState(todayInputValue())
  // false until the business date lookup has answered (or failed)
  const [dateLimitReady, setDateLimitReady] = useState(false)
  // true when the business date couldn't be read and today is the limit
  const [dateFallback, setDateFallback] = useState(false)
  // this visit's payment is on its way
  const [saving, setSaving] = useState(false)
  // "Check again" is reading the charge
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // false once the user has left this page, so a late answer moves nobody
  const open = useRef(true)
  // the newest read of the charge that is on screen; an older read that
  // answers late is not shown
  const shownRead = useRef(0)
  // whether this visit sent a payment
  const sentHere = useRef(false)

  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
    }
  }, [])

  /**
   * Reads the charge from Fineract. Its figures are shown unless the page
   * has closed or a newer read is already on screen. Throws if the read
   * fails.
   */
  const readCharge = useCallback(async () => {
    // a read from another tenant would show another client's figures
    if (signedInElsewhere()) throw new Error('Signed in elsewhere')
    const startedAt = startRead()
    const res = await chargesApi.retrieveClientCharge(
      clientId,
      chargeId,
      boundTo(target)
    )
    const shown = open.current && startedAt > shownRead.current
    if (shown) {
      shownRead.current = startedAt
      setCharge(res.data)
      setLoadFailed(false)
      setIsLoading(false)
      // these figures are on screen now, so a payment answered before this
      // read started no longer blocks paying (same render as the figures)
      readShown(key, startedAt)
    }
    return { data: res.data, shown }
  }, [clientId, chargeId, key, signedInElsewhere, target])

  useEffect(() => {
    ;(async () => {
      try {
        const { data, shown } = await readCharge()
        if (shown && data) setAmount(outstanding(data))
      } catch (err) {
        console.error("Couldn't load the charge to pay", err)
        if (open.current && shownRead.current === 0) setLoadFailed(true)
      } finally {
        if (open.current) setIsLoading(false)
      }
    })()
    ;(async () => {
      let latest = todayInputValue()
      let fallback = false
      try {
        latest = (await currentBusinessDate()) || latest
      } catch (err) {
        console.error('business date failed', err)
        fallback = true
      }
      if (!open.current) return
      // If the lookup fails, today is the limit, as everywhere else in the app
      // (lib/business-date). Fineract still checks the date when it saves.
      setMaxDate(latest)
      setDateFallback(fallback)
      setTransactionDate(prev => prev || latest)
      setDateLimitReady(true)
    })()
  }, [readCharge])

  // A payment sent from an earlier visit has been answered: show the charge
  // as Fineract has it now. Paying stays blocked until that read is on
  // screen. If it can't be read, nobody knows the figures, so paying stays
  // blocked until "Check again" works.
  const lastPayment = useRef(payment)
  useEffect(() => {
    const before = lastPayment.current
    lastPayment.current = payment
    if (before !== 'sending' || payment !== 'answered' || sentHere.current)
      return
    // the payment this read is for
    const attempt = paymentAttempt(key)
    ;(async () => {
      try {
        const { data, shown } = await readCharge()
        if (!shown || !data) return
        setAmount(outstanding(data))
        setError(t('payCharge.earlierPaymentSettled'))
      } catch (err) {
        console.error("Couldn't read the charge again", err)
        if (attempt !== undefined) markUnconfirmed(key, attempt)
      }
    })()
  }, [payment, readCharge, key, t])

  const backToClient = () => navigate(`/clients/${clientId}/general`)

  const amountError = payChargeAmountError(amount, charge?.amountOutstanding)
  const dateError =
    transactionDate && transactionDate > maxDate
      ? t(
          dateFallback
            ? 'payCharge.dateAfterToday'
            : 'payCharge.dateAfterBusinessDate'
        )
      : null
  const payable = canPayCharge(charge)
  const canSubmit =
    payable &&
    !amountError &&
    !dateError &&
    dateLimitReady &&
    Boolean(transactionDate) &&
    !saving &&
    !checking &&
    !payment

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit || !charge) return
    if (signedInElsewhere()) {
      setError(t('charge.signedInElsewhere'))
      return
    }
    const before = charge
    sentHere.current = true
    setSaving(true)
    setError(null)
    const attempt = markSending(key)
    try {
      // sent to the tenant checked above, even if another tab signs in to
      // another one before the request is built
      const res = await chargesApi.payOrWaiveClientCharge(
        clientId,
        chargeId,
        {
          amount: Number(amount),
          transactionDate,
          dateFormat: 'yyyy-MM-dd',
          locale: 'en',
        },
        'paycharge',
        boundTo(target)
      )
      // still blocked until a page shows the charge as it is now
      markAnswered(key, attempt)
      // the user may have left this page while the payment was on its way
      if (!open.current) return
      navigate(`/clients/${clientId}/general`, {
        state: {
          // with maker checker on, the payment waits for a checker
          successMessage: isPendingApproval(res.data)
            ? t('payCharge.sentForApproval')
            : t('payCharge.success'),
        } satisfies RouteSuccessState,
      })
    } catch (err) {
      console.error('Failed to pay charge', err)
      // A lost answer can hide a payment that Fineract did save, so read the
      // charge again before anyone can pay it a second time. Paying stays
      // blocked until that read (or, if the user has left, the next visit's
      // first read) is on screen.
      markAnswered(key, attempt)
      try {
        const { data, shown } = await readCharge()
        if (!open.current) return
        const changed = Boolean(data && figuresChanged(before, data))
        if (shown && data && changed) setAmount(outstanding(data))
        setError(
          changed
            ? t('payCharge.changedAfterError')
            : (datatableErrorMessage(err) ?? t('payCharge.error'))
        )
      } catch (readErr) {
        console.error("Couldn't read the charge again", readErr)
        markUnconfirmed(key, attempt)
      }
    } finally {
      if (open.current) setSaving(false)
    }
  }

  // "Check again" after a payment whose result isn't known
  const checkAgain = async () => {
    if (!charge) return
    if (signedInElsewhere()) {
      setError(t('charge.signedInElsewhere'))
      return
    }
    const before = charge
    setChecking(true)
    setError(null)
    try {
      const { data, shown } = await readCharge()
      if (!open.current) return
      const changed = Boolean(data && figuresChanged(before, data))
      if (shown && data && changed) setAmount(outstanding(data))
      setError(
        changed
          ? t('payCharge.changedAfterError')
          : t('payCharge.recheckNoChange')
      )
    } catch (err) {
      // still unknown: the notice and its button stay
      console.error("Couldn't read the charge again", err)
    } finally {
      if (open.current) setChecking(false)
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 bg-gray-50 dark:bg-zinc-900">
      <AppBreadCrumbs
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/clients' },
          { label: t('client'), href: `/clients/${clientId}/general` },
          {
            label: charge?.name || t('charge.breadcrumbLabel'),
            href: `/clients/${clientId}/charges/${chargeId}`,
          },
          { label: t('payCharge.title'), current: true },
        ]}
      />

      <div className="bg-white dark:bg-zinc-800 shadow-md rounded-lg p-8 max-w-2xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">{t('payCharge.title')}</h2>

        {isLoading && (
          <p className="text-sm text-zinc-500">{tc('actions.loading')}</p>
        )}

        {loadFailed && (
          <div
            role="alert"
            className="rounded-md bg-destructive/15 p-4 text-sm font-medium text-destructive"
          >
            {t('charge.loadError')}
          </div>
        )}

        {!isLoading && charge && !payable && (
          <div
            role="status"
            className="mb-6 rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-800 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200"
          >
            {t('payCharge.notPayable')}
          </div>
        )}

        {!isLoading && charge && (
          <form onSubmit={onSubmit} className="space-y-6" noValidate>
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              {t('payCharge.outstandingHint', {
                name: charge.name ?? '',
                amount: charge.amountOutstanding ?? 0,
                currency: charge.currency?.code ?? '',
              })}
            </p>

            <div className="w-full space-y-2">
              <Label htmlFor="pay-charge-amount">
                {t('payCharge.amount')}*
              </Label>
              <Input
                id="pay-charge-amount"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={amount}
                aria-invalid={Boolean(amount) && Boolean(amountError)}
                onChange={e => {
                  setAmount(e.target.value)
                  setError(null)
                }}
              />
              {amount && amountError && (
                <p className="text-sm text-destructive">
                  {t(`payCharge.${amountError}`, {
                    amount: charge.amountOutstanding ?? 0,
                  })}
                </p>
              )}
            </div>

            <div className="w-full space-y-2">
              <Label htmlFor="pay-charge-date">
                {t('payCharge.transactionDate')}*
              </Label>
              <Input
                id="pay-charge-date"
                type="date"
                min="2000-01-01"
                max={maxDate}
                value={transactionDate}
                aria-invalid={Boolean(dateError)}
                onChange={e => {
                  setTransactionDate(e.target.value)
                  setError(null)
                }}
              />
              {dateFallback && (
                <p className="text-sm text-zinc-500">
                  {t('payCharge.businessDateFallback')}
                </p>
              )}
              {dateError && (
                <p className="text-sm text-destructive">{dateError}</p>
              )}
            </div>

            {/* a payment sent earlier for this charge hasn't answered yet,
                or has and the charge is being read again */}
            {(payment === 'sending' || payment === 'answered') && !saving && (
              <div
                role="status"
                className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-800 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200"
              >
                {payment === 'sending'
                  ? t('payCharge.stillSending')
                  : t('payCharge.readingAfterPayment')}
              </div>
            )}

            {/* stays until Fineract's figures are known, even while the
                user edits the form */}
            {payment === 'unconfirmed' && (
              <div
                role="alert"
                className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
              >
                {t('payCharge.recheckFailed')}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="ml-2"
                  disabled={checking}
                  onClick={() => void checkAgain()}
                >
                  {checking ? tc('actions.loading') : t('payCharge.checkAgain')}
                </Button>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
              >
                {error}
              </div>
            )}

            <div className="flex gap-4 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={backToClient}
                disabled={saving}
              >
                {tc('actions.cancel')}
              </Button>
              <Button
                type="submit"
                disabled={!canSubmit}
                className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
              >
                {saving ? tc('actions.loading') : tc('actions.submit')}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

export default PayClientCharge
