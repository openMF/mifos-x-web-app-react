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
import { canPayCharge } from '../view-charge/charge-actions'
import { payChargeAmountError } from './pay-charge-validation'

const chargesApi = new ClientChargesApi(getConfiguration())

/**
 * Pays a client charge (POST /clients/{clientId}/charges/{chargeId}?command=paycharge),
 * like the Angular web app's Pay Charge page. The amount starts as what is
 * still outstanding and the date as the business date, which is also the
 * latest date allowed.
 */
const PayClientCharge = () => {
  const navigate = useNavigate()
  const { clientId, chargeId } = useParams<{
    clientId: string
    chargeId: string
  }>()
  const { t } = useTranslation('clients')
  const { t: tc } = useTranslation('common')

  // the charge on the form, with the client and charge ids it was loaded for,
  // so the charge shown is always the charge that gets paid
  const [loaded, setLoaded] = useState<{
    clientId: string
    chargeId: string
    charge: GetClientsChargesPageItems
  }>()
  const [isLoading, setIsLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [amount, setAmount] = useState('')
  const [transactionDate, setTransactionDate] = useState('')
  const [maxDate, setMaxDate] = useState(todayInputValue())
  // the pay page that is open now ("clientId:chargeId"), or null once the user
  // has left it, so an answer that comes later doesn't move them anywhere
  const openPage = useRef<string | null>(null)
  // false until the business date lookup has answered (or failed)
  const [dateLimitReady, setDateLimitReady] = useState(false)
  // true when the business date couldn't be read and today is the limit
  const [dateFallback, setDateFallback] = useState(false)
  // the page ("clientId:chargeId") whose payment is on its way, so a payment
  // for one charge never holds the buttons of another
  const [savingPage, setSavingPage] = useState<string | null>(null)
  // the page whose last payment failed and whose charge couldn't be read
  // again: no new payment until Fineract's figures are known
  const [recheckPage, setRecheckPage] = useState<string | null>(null)
  // the page whose charge is being read again after a failed payment
  const [recheckingPage, setRecheckingPage] = useState<string | null>(null)
  // every read of the charge takes a number; an answer is used only if no
  // later read has been used already, so an older answer never overwrites a
  // newer one (for example after leaving the page and coming back)
  const readCount = useRef(0)
  const usedRead = useRef(0)
  const takeRead = () => ++readCount.current
  const claimRead = (read: number) => {
    if (read < usedRead.current) return false
    usedRead.current = read
    return true
  }
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    openPage.current = `${clientId}:${chargeId}`
    return () => {
      openPage.current = null
    }
  }, [clientId, chargeId])

  useEffect(() => {
    if (!clientId || !chargeId) return
    let stale = false
    // a different charge starts with an empty form
    setLoaded(undefined)
    setAmount('')
    setTransactionDate('')
    setDateLimitReady(false)
    setDateFallback(false)
    setError(null)
    setIsLoading(true)
    setLoadFailed(false)
    const page = `${clientId}:${chargeId}`
    const read = takeRead()
    ;(async () => {
      try {
        const res = await chargesApi.retrieveClientCharge(
          Number(clientId),
          Number(chargeId)
        )
        // a re-read that started later has already filled the form
        if (stale || !claimRead(read)) return
        setLoaded({ clientId, chargeId, charge: res.data })
        setAmount(
          res.data?.amountOutstanding !== undefined
            ? String(res.data.amountOutstanding)
            : ''
        )
        // Fineract's figures were just read, so paying is safe again
        setRecheckPage(current => (current === page ? null : current))
      } catch (err) {
        if (stale || read < usedRead.current) return
        console.error("Couldn't load the charge to pay", err)
        setLoadFailed(true)
      } finally {
        if (!stale) setIsLoading(false)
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
      if (stale) return
      // If the lookup fails, today is the limit, as everywhere else in the app
      // (lib/business-date). Fineract still checks the date when it saves.
      setMaxDate(latest)
      setDateFallback(fallback)
      setTransactionDate(prev => prev || latest)
      setDateLimitReady(true)
    })()
    return () => {
      stale = true
    }
  }, [clientId, chargeId])

  const charge =
    loaded && loaded.clientId === clientId && loaded.chargeId === chargeId
      ? loaded.charge
      : undefined

  const currentPage = `${clientId}:${chargeId}`
  const saving = savingPage === currentPage
  const mustRecheck = recheckPage === currentPage
  const rechecking = recheckingPage === currentPage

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
    !mustRecheck &&
    !rechecking

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    // pay the charge that is on screen, by the ids it was loaded for
    if (!canSubmit || !loaded || !charge) return
    const page = `${loaded.clientId}:${loaded.chargeId}`
    const before = charge
    setSavingPage(page)
    setError(null)
    try {
      await chargesApi.payOrWaiveClientCharge(
        Number(loaded.clientId),
        Number(loaded.chargeId),
        {
          amount: Number(amount),
          transactionDate,
          dateFormat: 'yyyy-MM-dd',
          locale: 'en',
        },
        'paycharge'
      )
      // the user may have left this page while the payment was on its way
      if (openPage.current !== page) return
      navigate(`/clients/${loaded.clientId}/general`, {
        state: {
          successMessage: t('payCharge.success'),
        } satisfies RouteSuccessState,
      })
    } catch (err) {
      console.error('Failed to pay charge', err)
      if (openPage.current !== page) return
      // A lost answer can hide a payment that Fineract did save, so read the
      // charge again before the user can send it a second time.
      await readChargeAgain(
        loaded.clientId,
        loaded.chargeId,
        before,
        datatableErrorMessage(err) ?? t('payCharge.error')
      )
    } finally {
      setSavingPage(current => (current === page ? null : current))
    }
  }

  /**
   * Reads the charge from Fineract after a failed payment. If its figures
   * changed, the payment may have been saved, so the form takes the new
   * figures and says so. If it can't be read, paying stays blocked until a
   * read works ("Check again").
   */
  const readChargeAgain = async (
    payClientId: string,
    payChargeId: string,
    before: GetClientsChargesPageItems,
    failureMessage: string
  ) => {
    const page = `${payClientId}:${payChargeId}`
    const read = takeRead()
    setRecheckingPage(page)
    try {
      const res = await chargesApi.retrieveClientCharge(
        Number(payClientId),
        Number(payChargeId)
      )
      if (openPage.current !== page || !claimRead(read)) return
      const after = res.data
      setRecheckPage(current => (current === page ? null : current))
      const changed = Boolean(
        after &&
        (after.amountOutstanding !== before.amountOutstanding ||
          after.amountPaid !== before.amountPaid)
      )
      if (after) {
        // this read is the newest, so the form shows its figures
        setLoaded({
          clientId: payClientId,
          chargeId: payChargeId,
          charge: after,
        })
        setLoadFailed(false)
        setIsLoading(false)
        setAmount(current =>
          changed || current === ''
            ? after.amountOutstanding !== undefined
              ? String(after.amountOutstanding)
              : ''
            : current
        )
      }
      setError(changed ? t('payCharge.changedAfterError') : failureMessage)
    } catch (reloadErr) {
      console.error("Couldn't read the charge again", reloadErr)
      if (openPage.current !== page || read < usedRead.current) return
      setRecheckPage(page)
      // the notice with "Check again" below says what happened
      setError(null)
    } finally {
      setRecheckingPage(current => (current === page ? null : current))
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

            {error && !mustRecheck && (
              <div
                role="alert"
                className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
              >
                {error}
              </div>
            )}

            {/* stays until Fineract's figures are known, even while the
                user edits the form */}
            {mustRecheck && (
              <div
                role="alert"
                className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
              >
                {t('payCharge.recheckFailed')}
                {loaded && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="ml-2"
                    disabled={rechecking}
                    onClick={() =>
                      void readChargeAgain(
                        loaded.clientId,
                        loaded.chargeId,
                        loaded.charge,
                        t('payCharge.recheckNoChange')
                      )
                    }
                  >
                    {rechecking
                      ? tc('actions.loading')
                      : t('payCharge.checkAgain')}
                  </Button>
                )}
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
