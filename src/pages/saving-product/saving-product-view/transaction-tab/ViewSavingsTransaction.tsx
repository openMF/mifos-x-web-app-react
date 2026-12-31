/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { usePermissions } from '@/hooks/use-permissions'
import { formatDate } from '@/lib/date-utils'
import { ErrorMessage } from '@/pages/loans/loans-view/loan-view-components'
import { formatMoney } from '@/pages/recurring-deposits/recurring-deposit-account-view/recurring-deposit-account'

import { useSavingsAccountPath } from '../../saving-account-actions/useSavingsAccountPath'
import SavingsTransactionActionDialog from './SavingsTransactionActionDialog'
import {
  SAVINGS_TRANSACTION_PERMISSIONS,
  canEditTransaction,
  canUndoTransaction,
  canUndoTransfer,
  fetchSavingsTransaction,
  isOnHold,
  useSavingsTransactionsContext,
  type SavingsTransaction,
  type SavingsTransactionAction,
} from './savings-transactions'

const Detail = ({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) => (
  <div className="flex justify-between gap-4 border-b border-zinc-100 dark:border-zinc-700 pb-2">
    <dt className="text-zinc-500 dark:text-zinc-400">{label}</dt>
    <dd className="font-medium text-right">{children}</dd>
  </div>
)

const TransactionDetail = ({
  accountId,
  transactionId,
}: {
  accountId: number
  transactionId: number
}) => {
  const { t, i18n } = useTranslation('savings')
  const navigate = useNavigate()
  const accountPath = useSavingsAccountPath()
  const { can } = usePermissions()
  const { account, reload } = useSavingsTransactionsContext()

  const [transaction, setTransaction] = useState<SavingsTransaction | null>(
    null
  )
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [transferUndoable, setTransferUndoable] = useState(false)
  const [action, setAction] = useState<SavingsTransactionAction | null>(null)

  const mayUndoTransfer = can(SAVINGS_TRANSACTION_PERMISSIONS.undoTransfer)

  useEffect(() => {
    let active = true
    setFailed(false)
    fetchSavingsTransaction(accountId, transactionId)
      .then(data => {
        if (active) setTransaction(data)
      })
      .catch(e => {
        console.error('Failed to load the savings transaction', e)
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [accountId, transactionId, attempt])

  // Undo Transfer stays hidden until it is known to be allowed.
  useEffect(() => {
    if (!transaction || !mayUndoTransfer) return
    let active = true
    canUndoTransfer(transaction)
      .then(allowed => {
        if (active) setTransferUndoable(allowed)
      })
      .catch(e => console.error('undo transfer check failed', e))
    return () => {
      active = false
    }
  }, [transaction, mayUndoTransfer])

  const listPath = `${accountPath}/transactions`
  const accountActive = Boolean(account?.status?.active)

  if (failed) {
    return (
      <div role="alert" className="space-y-4">
        <ErrorMessage>{t('transactions.loadOneFailed')}</ErrorMessage>
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => navigate(listPath)}>
            {t('transactions.back')}
          </Button>
          <Button variant="outline" onClick={() => setAttempt(n => n + 1)}>
            {t('buttons.retry')}
          </Button>
        </div>
      </div>
    )
  }
  if (!transaction) return <p>{t('transactions.loading')}</p>

  const payment = transaction.paymentDetailData
  const paymentRows = (
    [
      ['paymentType', payment?.paymentType?.name],
      ['accountNumber', payment?.accountNumber],
      ['checkNumber', payment?.checkNumber],
      ['routingCode', payment?.routingCode],
      ['receiptNumber', payment?.receiptNumber],
      ['bankNumber', payment?.bankNumber],
    ] as const
  ).filter(([, value]) => value)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h3 className="text-lg font-semibold">
            {t('transactions.viewTitle', { id: transaction.id })}
          </h3>
          {transaction.reversed && (
            <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700 dark:bg-red-950 dark:text-red-300">
              {t('transactions.reversed')}
            </span>
          )}
          {isOnHold(transaction) && (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              {t('transactions.onHold')}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => navigate(listPath)}>
            {t('transactions.back')}
          </Button>
          <Button
            variant="outline"
            onClick={() => navigate(`${listPath}/${transaction.id}/receipt`)}
          >
            {t('transactions.viewReceipt')}
          </Button>
          {canEditTransaction(transaction, accountActive) &&
            can(SAVINGS_TRANSACTION_PERMISSIONS.edit) && (
              <Button
                className="bg-[#0e77b7] hover:bg-[#0662a3]"
                onClick={() => navigate(`${listPath}/${transaction.id}/edit`)}
              >
                {t('transactions.edit')}
              </Button>
            )}
          {isOnHold(transaction) &&
            can(SAVINGS_TRANSACTION_PERMISSIONS.release) && (
              <Button
                className="bg-[#0e77b7] hover:bg-[#0662a3]"
                onClick={() => setAction('release')}
              >
                {t('transactions.release.title')}
              </Button>
            )}
          {canUndoTransaction(transaction, accountActive) &&
            can(SAVINGS_TRANSACTION_PERMISSIONS.undo) && (
              <Button variant="destructive" onClick={() => setAction('undo')}>
                {t('transactions.undo.title')}
              </Button>
            )}
          {accountActive && transferUndoable && mayUndoTransfer && (
            <Button
              variant="destructive"
              onClick={() => setAction('undoTransfer')}
            >
              {t('transactions.undoTransfer.title')}
            </Button>
          )}
        </div>
      </div>

      <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-sm md:grid-cols-2">
        <Detail label={t('transactions.columns.id')}>{transaction.id}</Detail>
        <Detail label={t('transactions.columns.type')}>
          {transaction.transactionType?.value ?? '—'}
        </Detail>
        <Detail label={t('transactions.columns.date')}>
          {formatDate(transaction.date, i18n.language)}
        </Detail>
        <Detail label={t('transactions.currency')}>
          {transaction.currency?.displayLabel ??
            transaction.currency?.code ??
            '—'}
        </Detail>
        <Detail label={t('fields.amount')}>
          {formatMoney(transaction.amount, transaction.currency, i18n.language)}
        </Detail>
        {transaction.externalId && (
          <Detail label={t('transactions.columns.externalId')}>
            {transaction.externalId}
          </Detail>
        )}
        {transaction.transfer?.transferDescription && (
          <Detail label={t('transactions.transfer')}>
            {transaction.transfer.transferDescription}
          </Detail>
        )}
        {transaction.reasonForBlock && (
          <Detail label={t('fields.reason')}>
            {transaction.reasonForBlock}
          </Detail>
        )}
        {transaction.note && (
          <Detail label={t('fields.note')}>{transaction.note}</Detail>
        )}
      </dl>

      {paymentRows.length > 0 && (
        <div className="space-y-3">
          <h4 className="font-medium">{t('transactions.paymentDetails')}</h4>
          <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-sm md:grid-cols-2">
            {paymentRows.map(([key, value]) => (
              <Detail
                key={key}
                label={
                  key === 'paymentType'
                    ? t('fields.paymentType')
                    : t(`transactions.payment.${key}`)
                }
              >
                {value}
              </Detail>
            ))}
          </dl>
        </div>
      )}

      {action && (
        <SavingsTransactionActionDialog
          accountId={accountId}
          transaction={transaction}
          action={action}
          onClose={() => setAction(null)}
          onDone={() => {
            reload?.()
            navigate(listPath)
          }}
        />
      )}
    </div>
  )
}

const ViewSavingsTransaction = () => {
  const { accountId, transactionId } = useParams()
  // Remount per transaction, so nothing of the previous one is kept.
  return (
    <TransactionDetail
      key={`${accountId}-${transactionId}`}
      accountId={Number(accountId)}
      transactionId={Number(transactionId)}
    />
  )
}

export default ViewSavingsTransaction
