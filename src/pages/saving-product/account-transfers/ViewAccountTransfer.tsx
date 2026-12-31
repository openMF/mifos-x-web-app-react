/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useAccountBreadcrumbs } from '@/components/custom/breadcrumbs/accountBreadcrumbs'
import { Button } from '@/components/ui/button'
import { AccountTransfersApi } from '@/fineract-api'
import { formatDate } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'

import { useSavingsAccountPath } from '../saving-account-actions/useSavingsAccountPath'

const accountTransfersApi = new AccountTransfersApi(getConfiguration())

// Fineract's account type ids for a loan and a savings account
const LOAN_ACCOUNT_TYPE = 1
const SAVINGS_ACCOUNT_TYPE = 2

/**
 * GET /accounttransfers/{transferId}. The generated response type has the
 * date as a string and leaves out the currency's decimal places.
 */
interface AccountTransfer {
  id: number
  reversed?: boolean
  currency?: { code?: string; displaySymbol?: string; decimalPlaces?: number }
  transferAmount?: number
  transferDate?: number[] | string
  transferDescription?: string
  fromOffice?: { name?: string }
  fromClient?: { id?: number; displayName?: string }
  fromAccountType?: { id?: number; value?: string }
  fromAccount?: { id?: number; accountNo?: string }
  toOffice?: { name?: string }
  toClient?: { id?: number; displayName?: string }
  toAccountType?: { id?: number; value?: string }
  toAccount?: { id?: number; accountNo?: string }
}

/** One side of the transfer: who the money left, or who it went to. */
interface TransferSide {
  office?: { name?: string }
  client?: { id?: number; displayName?: string }
  accountType?: { id?: number; value?: string }
  account?: { id?: number; accountNo?: string }
}

/** Symbol, amount and code, such as `$ 1,250.00 (USD)`. */
const formatAmount = (
  { transferAmount, currency }: AccountTransfer,
  locale: string
) => {
  if (transferAmount == null) return '—'
  const digits = currency?.decimalPlaces ?? 2
  const amount = new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(transferAmount)
  return [
    currency?.displaySymbol,
    amount,
    currency?.code && `(${currency.code})`,
  ]
    .filter(Boolean)
    .join(' ')
}

const Section = ({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) => (
  <section className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm p-6">
    <h2 className="text-lg font-medium mb-4">{title}</h2>
    <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 text-sm">
      {children}
    </dl>
  </section>
)

const Detail = ({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) => (
  <div className="flex justify-between gap-4 border-b border-zinc-100 dark:border-zinc-700 pb-2">
    <dt className="text-zinc-500 dark:text-zinc-400">{label}</dt>
    <dd className="font-medium text-right break-words min-w-0">{children}</dd>
  </div>
)

const DetailLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link
    to={to}
    className="text-[#0e77b7] hover:underline dark:text-sky-400 dark:hover:text-sky-300"
  >
    {children}
  </Link>
)

const SideSection = ({
  title,
  side,
}: {
  title: string
  side: TransferSide
}) => {
  const { t } = useTranslation('savings')
  const { office, client, accountType, account } = side

  const accountTypeLabel =
    accountType?.id === LOAN_ACCOUNT_TYPE
      ? t('accountTransfer.accountTypes.loan')
      : accountType?.id === SAVINGS_ACCOUNT_TYPE
        ? t('accountTransfer.accountTypes.savings')
        : accountType?.value

  const clientPath = client?.id != null ? `/clients/${client.id}` : undefined
  // the app has no page yet for the loan of a client, so only a savings
  // account is a link
  const accountPath =
    clientPath &&
    accountType?.id === SAVINGS_ACCOUNT_TYPE &&
    account?.id != null
      ? `${clientPath}/savings-accounts/${account.id}/general`
      : undefined

  return (
    <Section title={title}>
      <Detail label={t('accountTransfer.office')}>{office?.name || '—'}</Detail>
      <Detail label={t('accountTransfer.client')}>
        {clientPath && client?.displayName ? (
          <DetailLink to={`${clientPath}/general`}>
            {client.displayName}
          </DetailLink>
        ) : (
          client?.displayName || '—'
        )}
      </Detail>
      <Detail label={t('accountTransfer.accountType')}>
        {accountTypeLabel || '—'}
      </Detail>
      <Detail label={t('accountTransfer.accountNo')}>
        {accountPath && account?.accountNo ? (
          <DetailLink to={accountPath}>{account.accountNo}</DetailLink>
        ) : (
          account?.accountNo || '—'
        )}
      </Detail>
    </Section>
  )
}

const TransferDetails = ({ transferId }: { transferId: string }) => {
  const { t, i18n } = useTranslation('savings')
  const { accountId } = useParams()
  const navigate = useNavigate()
  const savingsAccountPath = useSavingsAccountPath()

  const [transfer, setTransfer] = useState<AccountTransfer | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    setFailed(false)
    accountTransfersApi
      .retrieveOne9(Number(transferId))
      .then(res => {
        if (active) setTransfer(res.data as unknown as AccountTransfer)
      })
      .catch(e => {
        console.error('Failed to load the account transfer', e)
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [transferId, attempt])

  const from: TransferSide = {
    office: transfer?.fromOffice,
    client: transfer?.fromClient,
    accountType: transfer?.fromAccountType,
    account: transfer?.fromAccount,
  }
  const to: TransferSide = {
    office: transfer?.toOffice,
    client: transfer?.toClient,
    accountType: transfer?.toAccountType,
    account: transfer?.toAccount,
  }

  // the savings account in the URL is one side of the transfer
  const current = [from, to].find(
    side =>
      side.accountType?.id === SAVINGS_ACCOUNT_TYPE &&
      side.account?.id === Number(accountId)
  )
  const breadcrumbs = [
    ...useAccountBreadcrumbs({
      ownerLabel: current?.client?.displayName,
      accountLabel: current?.account?.accountNo,
    }),
    { label: t('accountTransfer.title') },
  ]

  return (
    <div className="min-h-screen px-6 py-10 max-w-5xl mx-auto">
      <AppBreadCrumbs items={breadcrumbs} />

      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-semibold">
            {t('accountTransfer.title')}
          </h1>
          {transfer && (
            <span
              className={`px-2 py-1 rounded-full text-xs font-medium ${
                transfer.reversed
                  ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
              }`}
            >
              {transfer.reversed
                ? t('accountTransfer.reversed')
                : t('accountTransfer.active')}
            </span>
          )}
        </div>
        <Button
          variant="outline"
          onClick={() => navigate(`${savingsAccountPath}/transactions`)}
        >
          {t('accountTransfer.back')}
        </Button>
      </div>

      {failed ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {t('accountTransfer.loadFailed')}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAttempt(n => n + 1)}
          >
            {t('buttons.retry')}
          </Button>
        </div>
      ) : !transfer ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          {t('accountTransfer.loading')}
        </p>
      ) : (
        <div className="space-y-6">
          <Section title={t('accountTransfer.transactionDetails')}>
            <Detail label={t('accountTransfer.amount')}>
              {formatAmount(transfer, i18n.language)}
            </Detail>
            <Detail label={t('fields.transactionDate')}>
              {formatDate(transfer.transferDate, i18n.language)}
            </Detail>
            <Detail label={t('accountTransfer.description')}>
              {transfer.transferDescription || '—'}
            </Detail>
          </Section>
          <SideSection
            title={t('accountTransfer.transferredFrom')}
            side={from}
          />
          <SideSection title={t('accountTransfer.transferredTo')} side={to} />
        </div>
      )}
    </div>
  )
}

const ViewAccountTransfer = () => {
  const { transferId = '' } = useParams()
  // Remount per transfer, so nothing of the previous one is kept.
  return <TransferDetails key={transferId} transferId={transferId} />
}

export default ViewAccountTransfer
