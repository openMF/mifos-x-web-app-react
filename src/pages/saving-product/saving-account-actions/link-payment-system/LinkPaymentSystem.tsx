/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { SavingsAccountApi } from '@/fineract-api'
import { useRequestTarget } from '@/hooks/use-request-target'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { envConfig } from '@/lib/env-config'
import { getConfiguration } from '@/lib/fineract-openapi'
import { cn } from '@/lib/utils'
import { ErrorMessage } from '@/pages/loans/loans-view/loan-view-components'
import NotFound from '@/pages/not-found/NotFound'

import { Trash2 } from 'lucide-react'

import { useSavingsAccountPath } from '../useSavingsAccountPath'
import {
  isValidOtp,
  isValidPhoneNumber,
  linkedAccountLabel,
  normalizePhoneNumber,
  paymentSystemApi,
  type LinkedPhone,
} from './payment-system'
import { useSavingsActionBreadcrumbs } from '../useSavingsActionBreadcrumbs'

const savingsApi = new SavingsAccountApi(getConfiguration())

type View = 'list' | 'add' | 'remove'
type Busy = 'list' | 'linkOtp' | 'link' | 'unlinkOtp' | 'unlink' | null
/**
 * A message as its translation key, with Fineract's own text after it. It is
 * translated when shown, so a language change doesn't repeat the requests.
 */
type Message = {
  key:
    | 'loadAccount'
    | 'loadPhones'
    | 'otpSent'
    | 'sendOtp'
    | 'linked'
    | 'link'
    | 'removed'
    | 'remove'
  detail?: string
}
type Status = Message & { type: 'success' | 'error' | 'info' }

const failure = (key: Message['key'], e: unknown): Status => ({
  type: 'error',
  key,
  detail: datatableErrorMessage(e) ?? undefined,
})

/** The phone number with the Costa Rica country code in front */
const PhoneField = ({
  id,
  value,
  onChange,
  disabled,
}: {
  id: string
  value: string
  onChange?: (value: string) => void
  disabled?: boolean
}) => (
  <div className="flex items-center rounded-md border border-input focus-within:ring-2 focus-within:ring-ring">
    <span className="pl-3 pr-1 text-sm text-muted-foreground">+506</span>
    <Input
      id={id}
      value={value}
      disabled={disabled}
      inputMode="numeric"
      autoComplete="tel-national"
      className="border-0 shadow-none focus-visible:ring-0"
      onChange={e => onChange?.(e.target.value)}
    />
  </div>
)

/**
 * Savings account > Link to payment system: links phone numbers to the
 * account for fast payments (SINPE Móvil) through the interbank transfers
 * connector, and removes them, each confirmed with an OTP sent to the phone.
 * As in the Angular web app, offered on a client's account unless the
 * connector is switched off (MIFOS_INTERBANK_TRANSFERS_ENABLED=false).
 */
const LinkPaymentSystem = () => {
  const { accountId } = useParams()
  if (!envConfig.interbankTransfersEnabled) return <NotFound />
  // keyed by account, so nothing of another account (its IBAN, a pending
  // request) carries over when the route moves to a different account
  return <LinkPaymentSystemPage key={accountId} />
}

const LinkPaymentSystemPage = () => {
  const { t } = useTranslation('savings')
  const { accountId } = useParams()
  const navigate = useNavigate()
  const accountPath = useSavingsAccountPath()
  const title = t('menu.linkPaymentSystem')
  const breadcrumbs = useSavingsActionBreadcrumbs(title)

  const { targetChanged, isSameTarget } = useRequestTarget()

  const [clientId, setClientId] = useState<number | undefined>()
  // the account's external id is its IBAN
  const [iban, setIban] = useState('')
  const [accountLoaded, setAccountLoaded] = useState(false)
  // the account could not be loaded: said apart from a missing IBAN, and kept
  // until a retry loads it
  const [accountError, setAccountError] = useState<Message | null>(null)
  const [accountAttempt, setAccountAttempt] = useState(0)

  const [view, setView] = useState<View>('list')
  const [phones, setPhones] = useState<LinkedPhone[]>([])
  // the list could not be loaded (or refreshed), so it is not shown: it is
  // not known to be empty or current
  const [phonesError, setPhonesError] = useState<Message | null>(null)
  const [selected, setSelected] = useState<LinkedPhone | null>(null)
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [busy, setBusy] = useState<Busy>(null)
  const [status, setStatus] = useState<Status | null>(null)

  useEffect(() => {
    if (!accountId || !isSameTarget()) return
    let active = true
    savingsApi
      .retrieveOne25(Number(accountId))
      .then(res => {
        if (!active) return
        setClientId(res.data.clientId)
        setIban(res.data.externalId ?? '')
        setAccountLoaded(true)
        setAccountError(null)
      })
      .catch(e => {
        if (!active) return
        setAccountError(failure('loadAccount', e))
      })
    return () => {
      active = false
    }
  }, [accountId, accountAttempt, isSameTarget])

  const loadPhones = useCallback(
    async (success?: Message['key']) => {
      if (!accountId || !isSameTarget()) return
      setBusy('list')
      try {
        setPhones(await paymentSystemApi.linkedPhones(Number(accountId)))
        setPhonesError(null)
      } catch (e) {
        // after a link or unlink, its success stays, but the old list is not
        // shown as if it were current
        setPhonesError(failure('loadPhones', e))
      } finally {
        setView('list')
        setSelected(null)
        setStatus(success ? { type: 'success', key: success } : null)
        setBusy(null)
      }
    },
    [accountId, isSameTarget]
  )

  useEffect(() => {
    loadPhones()
  }, [loadPhones])

  const text = ({ key, detail }: Message) => {
    const message = t(`linkPaymentSystem.messages.${key}`)
    return detail ? `${message} ${detail}` : message
  }

  const missingIban = accountLoaded && !accountError && !iban
  const resetOtp = () => {
    setOtp('')
    setOtpSent(false)
  }

  const showList = () => {
    setView('list')
    setSelected(null)
    resetOtp()
    setStatus(null)
  }

  const showAdd = () => {
    setView('add')
    setPhone('')
    resetOtp()
    setStatus(null)
  }

  const requestUnlinkOtp = async (link: LinkedPhone) => {
    if (!clientId || !isSameTarget()) return
    const number = normalizePhoneNumber(link.mobileNumber)
    setBusy('unlinkOtp')
    setOtp('')
    setStatus(null)
    try {
      await paymentSystemApi.requestOtp(clientId, number)
      setOtpSent(true)
      setStatus({ type: 'info', key: 'otpSent' })
    } catch (e) {
      setStatus(failure('sendOtp', e))
    } finally {
      setBusy(null)
    }
  }

  const showRemove = (link: LinkedPhone) => {
    setView('remove')
    setSelected(link)
    resetOtp()
    requestUnlinkOtp(link)
  }

  const requestLinkOtp = async () => {
    if (!clientId || !isSameTarget()) return
    const number = normalizePhoneNumber(phone)
    setBusy('linkOtp')
    setOtp('')
    setStatus(null)
    try {
      await paymentSystemApi.requestOtp(clientId, number)
      if (!isSameTarget()) return
      await paymentSystemApi.verifyPhone(number)
      setOtpSent(true)
      setStatus({ type: 'info', key: 'otpSent' })
    } catch (e) {
      setStatus(failure('sendOtp', e))
    } finally {
      setBusy(null)
    }
  }

  const submitLink = async () => {
    if (!clientId || !isSameTarget()) return
    setBusy('link')
    setStatus(null)
    try {
      await paymentSystemApi.link({
        clientId,
        phoneNumber: normalizePhoneNumber(phone),
        iban,
        otp,
      })
      resetOtp()
      await loadPhones('linked')
    } catch (e) {
      setBusy(null)
      setStatus(failure('link', e))
    }
  }

  const submitUnlink = async () => {
    if (!clientId || !selected || !isSameTarget()) return
    setBusy('unlink')
    setStatus(null)
    try {
      await paymentSystemApi.unlink(
        normalizePhoneNumber(selected.mobileNumber),
        {
          clientId,
          otp,
        }
      )
      resetOtp()
      await loadPhones('removed')
    } catch (e) {
      setBusy(null)
      setStatus(failure('remove', e))
    }
  }

  const canRequestLinkOtp =
    !busy && Boolean(clientId) && Boolean(iban) && isValidPhoneNumber(phone)
  const canLink = canRequestLinkOtp && otpSent && isValidOtp(otp)
  const canUnlink = !busy && otpSent && isValidOtp(otp)

  if (targetChanged)
    return (
      <div className="min-h-screen px-6 py-10">
        <AppBreadCrumbs items={breadcrumbs} />
        <div className="max-w-3xl mx-auto mt-6">
          <ErrorMessage>{t('view.targetChanged')}</ErrorMessage>
        </div>
      </div>
    )

  return (
    <div className="min-h-screen px-6 py-10">
      <AppBreadCrumbs items={breadcrumbs} />

      <div className="max-w-3xl mx-auto">
        <div className="mt-6 bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm p-8 space-y-6">
          <h2 className="text-2xl font-semibold">{title}</h2>

          {accountError && (
            <div className="flex items-center gap-3">
              <div
                role="alert"
                className="flex-1 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
              >
                {text(accountError)}
              </div>
              <Button
                variant="outline"
                onClick={() => setAccountAttempt(n => n + 1)}
              >
                {t('buttons.retry')}
              </Button>
            </div>
          )}

          {view === 'list' && (
            <>
              <div className="flex items-center justify-between">
                <span className="font-medium">
                  {t('linkPaymentSystem.linkedPhones')}
                </span>
                <Button onClick={showAdd} disabled={Boolean(busy)}>
                  {t('linkPaymentSystem.add')}
                </Button>
              </div>
              {busy === 'list' ? (
                <p className="text-sm text-muted-foreground">
                  {t('view.loading')}
                </p>
              ) : phonesError ? (
                <div className="flex items-center gap-3">
                  <div
                    role="alert"
                    className="flex-1 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
                  >
                    {text(phonesError)}
                  </div>
                  <Button variant="outline" onClick={() => loadPhones()}>
                    {t('buttons.retry')}
                  </Button>
                </div>
              ) : phones.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t('linkPaymentSystem.noPhones')}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>
                        {t('linkPaymentSystem.accountToLink')}
                      </TableHead>
                      <TableHead>{t('linkPaymentSystem.status')}</TableHead>
                      <TableHead>{t('linkPaymentSystem.phone')}</TableHead>
                      <TableHead className="text-center">
                        {t('linkPaymentSystem.actions')}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {phones.map(link => (
                      <TableRow key={`${link.mobileNumber}-${link.iban}`}>
                        <TableCell>{linkedAccountLabel(link)}</TableCell>
                        <TableCell>{link.status ?? ''}</TableCell>
                        <TableCell>+506 {link.mobileNumber ?? ''}</TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="text-red-600"
                            aria-label={t('linkPaymentSystem.removePhone', {
                              phone: link.mobileNumber ?? '',
                            })}
                            title={t('linkPaymentSystem.remove')}
                            disabled={Boolean(busy) || !clientId}
                            onClick={() => showRemove(link)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </>
          )}

          {view === 'add' && (
            <>
              {missingIban && (
                <div role="alert">
                  <ErrorMessage>
                    {t('linkPaymentSystem.missingIban')}
                  </ErrorMessage>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="link-account">
                  {t('linkPaymentSystem.accountToLink')}
                </Label>
                <Input id="link-account" value={iban} disabled />
              </div>

              <div className="space-y-2">
                <Label>{t('linkPaymentSystem.linkBy')}</Label>
                <RadioGroup value="phone" className="flex gap-6">
                  <div className="flex items-center gap-2">
                    <RadioGroupItem value="phone" id="link-by-phone" />
                    <Label htmlFor="link-by-phone">
                      {t('linkPaymentSystem.phone')}
                    </Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <RadioGroupItem value="mail" id="link-by-mail" disabled />
                    <Label htmlFor="link-by-mail" className="opacity-50">
                      {t('linkPaymentSystem.mail')}
                    </Label>
                  </div>
                </RadioGroup>
                <p className="text-xs text-muted-foreground">
                  {t('linkPaymentSystem.mailUnavailable')}
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="link-phone">
                  {t('linkPaymentSystem.phone')}*
                </Label>
                <div className="flex gap-3">
                  <div className="flex-1">
                    <PhoneField
                      id="link-phone"
                      value={phone}
                      disabled={missingIban || Boolean(busy)}
                      onChange={value => {
                        setPhone(value)
                        resetOtp()
                        setStatus(null)
                      }}
                    />
                  </div>
                  <Button
                    variant="outline"
                    disabled={!canRequestLinkOtp}
                    onClick={requestLinkOtp}
                  >
                    {busy === 'linkOtp'
                      ? t('linkPaymentSystem.requesting')
                      : t('linkPaymentSystem.requestOtp')}
                  </Button>
                </div>
                <p
                  className={cn(
                    'text-xs',
                    phone && !isValidPhoneNumber(phone)
                      ? 'text-red-600'
                      : 'text-muted-foreground'
                  )}
                >
                  {t('linkPaymentSystem.phoneHint')}
                </p>
              </div>

              {otpSent && (
                <div className="space-y-2">
                  <Label htmlFor="link-otp">
                    {t('linkPaymentSystem.otp')}*
                  </Label>
                  <Input
                    id="link-otp"
                    value={otp}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    onChange={e => setOtp(e.target.value)}
                  />
                  {otp && !isValidOtp(otp) && (
                    <p className="text-xs text-red-600">
                      {t('linkPaymentSystem.otpDigits')}
                    </p>
                  )}
                </div>
              )}
            </>
          )}

          {view === 'remove' && selected && (
            <>
              <div className="space-y-2">
                <Label htmlFor="unlink-account">
                  {t('linkPaymentSystem.accountToLink')}
                </Label>
                <Input
                  id="unlink-account"
                  value={linkedAccountLabel(selected)}
                  disabled
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="unlink-phone">
                  {t('linkPaymentSystem.phone')}
                </Label>
                <PhoneField
                  id="unlink-phone"
                  value={normalizePhoneNumber(selected.mobileNumber)}
                  disabled
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-end justify-between gap-3">
                  <Label htmlFor="unlink-otp">
                    {t('linkPaymentSystem.otp')}*
                  </Label>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={Boolean(busy) || !clientId}
                    onClick={() => requestUnlinkOtp(selected)}
                  >
                    {busy === 'unlinkOtp'
                      ? t('linkPaymentSystem.requesting')
                      : t('linkPaymentSystem.requestOtp')}
                  </Button>
                </div>
                <Input
                  id="unlink-otp"
                  value={otp}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  onChange={e => setOtp(e.target.value)}
                />
                {otp && !isValidOtp(otp) && (
                  <p className="text-xs text-red-600">
                    {t('linkPaymentSystem.otpDigits')}
                  </p>
                )}
              </div>
            </>
          )}

          {status && (
            <div
              role={status.type === 'error' ? 'alert' : 'status'}
              className={cn(
                'rounded-md border px-4 py-2 text-sm',
                status.type === 'error' &&
                  'border-red-300 bg-red-50 text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300',
                status.type === 'success' &&
                  'border-green-300 bg-green-50 text-green-800 dark:border-green-700 dark:bg-green-950 dark:text-green-300',
                status.type === 'info' &&
                  'border-zinc-300 bg-zinc-50 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
              )}
            >
              {text(status)}
            </div>
          )}

          <div className="flex justify-end gap-3">
            {view === 'list' ? (
              <Button
                variant="outline"
                onClick={() => navigate(`${accountPath}/general`)}
              >
                {t('buttons.back')}
              </Button>
            ) : (
              <>
                {/* kept until a request is done, so its answer can't land on
                    another phone or view */}
                <Button
                  variant="outline"
                  onClick={showList}
                  disabled={Boolean(busy)}
                >
                  {t('buttons.cancel')}
                </Button>
                {view === 'add' ? (
                  <Button disabled={!canLink} onClick={submitLink}>
                    {busy === 'link'
                      ? t('linkPaymentSystem.submitting')
                      : t('linkPaymentSystem.add')}
                  </Button>
                ) : (
                  <Button
                    variant="destructive"
                    disabled={!canUnlink}
                    onClick={submitUnlink}
                  >
                    {busy === 'unlink'
                      ? t('linkPaymentSystem.submitting')
                      : t('linkPaymentSystem.remove')}
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default LinkPaymentSystem
