/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { MoreVertical } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { SavingsAccountApi, type CurrencyData } from '@/fineract-api'
import { usePermissions } from '@/hooks/use-permissions'
import { formatDate } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import { ErrorMessage } from '@/pages/loans/loans-view/loan-view-components'
import { formatMoney } from '@/pages/recurring-deposits/recurring-deposit-account-view/recurring-deposit-account'

import { useSavingsAccountPath } from '../../saving-account-actions/useSavingsAccountPath'
import SavingsTransactionActionDialog from './SavingsTransactionActionDialog'
import {
  SAVINGS_TRANSACTION_PERMISSIONS,
  canUndoTransaction,
  canUndoTransfer,
  isAccrual,
  isDebit,
  isOnHold,
  useSavingsTransactionsContext,
  type SavingsTransaction,
  type SavingsTransactionAction,
} from './savings-transactions'

const api = new SavingsAccountApi(getConfiguration())

const TransactionsTable = ({ accountId }: { accountId: number }) => {
  const { t, i18n } = useTranslation('savings')
  const navigate = useNavigate()
  const accountPath = useSavingsAccountPath()
  const { can } = usePermissions()
  const { reload, loadFailed } = useSavingsTransactionsContext()

  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [version, setVersion] = useState(0)
  const [transactions, setTransactions] = useState<SavingsTransaction[]>([])
  const [accountActive, setAccountActive] = useState(false)
  const [currency, setCurrency] = useState<CurrencyData | undefined>()
  const [hideReversed, setHideReversed] = useState(false)
  const [hideAccruals, setHideAccruals] = useState(false)
  /** Whether each transfer can be undone, checked when its menu opens. */
  const [undoableTransfers, setUndoableTransfers] = useState<
    Record<number, boolean>
  >({})
  const [pending, setPending] = useState<{
    transaction: SavingsTransaction
    action: SavingsTransactionAction
  } | null>(null)

  // Raised by each load, so a transfer check started before it is ignored
  const loadId = useRef(0)

  const refresh = () => setVersion(n => n + 1)

  useEffect(() => {
    let active = true
    loadId.current += 1
    setUndoableTransfers({})
    setLoading(true)
    setFailed(false)
    api
      .retrieveOne25(accountId, undefined, undefined, 'transactions')
      .then(res => {
        if (!active) return
        setTransactions(
          (res.data?.transactions ?? []) as unknown as SavingsTransaction[]
        )
        setCurrency(res.data?.currency)
        setAccountActive(Boolean(res.data?.status?.active))
      })
      .catch(e => {
        console.error('Failed to load transactions', e)
        if (active) setFailed(true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [accountId, version])

  if (failed) {
    return (
      <div role="alert" className="flex items-center gap-3">
        <div className="flex-1">
          <ErrorMessage>{t('transactions.loadFailed')}</ErrorMessage>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            refresh()
            if (loadFailed) reload?.()
          }}
        >
          {t('buttons.retry')}
        </Button>
      </div>
    )
  }

  const listPath = `${accountPath}/transactions`
  const money = (value?: number) => formatMoney(value, currency, i18n.language)
  const mayUndo = can(SAVINGS_TRANSACTION_PERMISSIONS.undo)
  const mayUndoTransfer = can(SAVINGS_TRANSACTION_PERMISSIONS.undoTransfer)
  const mayRelease = can(SAVINGS_TRANSACTION_PERMISSIONS.release)

  const onHold = transactions.filter(isOnHold)
  const shown = transactions.filter(
    tx => !(hideReversed && tx.reversed) && !(hideAccruals && isAccrual(tx))
  )

  // A failed check is not stored, so opening the menu again retries it.
  const checkTransfer = (tx: SavingsTransaction) => {
    if (!mayUndoTransfer || tx.transfer?.id == null) return
    if (undoableTransfers[tx.id] !== undefined) return
    const startedIn = loadId.current
    canUndoTransfer(tx)
      .then(allowed => {
        if (startedIn !== loadId.current) return
        setUndoableTransfers(prev => ({ ...prev, [tx.id]: allowed }))
      })
      .catch(e => console.error('undo transfer check failed', e))
  }

  return (
    <div className="space-y-6">
      {onHold.length > 0 && (
        <section aria-labelledby="savings-on-hold" className="space-y-3">
          <h3 id="savings-on-hold" className="font-semibold">
            {t('transactions.onHoldTitle')}
          </h3>
          <div className="border rounded bg-white dark:bg-zinc-900">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('transactions.columns.id')}</TableHead>
                  <TableHead>{t('transactions.columns.date')}</TableHead>
                  <TableHead>{t('fields.reason')}</TableHead>
                  <TableHead className="text-right">
                    {t('fields.amount')}
                  </TableHead>
                  <TableHead className="text-right">
                    {t('transactions.columns.actions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {onHold.map(tx => (
                  <TableRow key={tx.id}>
                    <TableCell>{tx.id}</TableCell>
                    <TableCell>{formatDate(tx.date, i18n.language)}</TableCell>
                    <TableCell>{tx.reasonForBlock || '—'}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {money(tx.amount)}
                    </TableCell>
                    <TableCell className="text-right">
                      {mayRelease && (
                        <Button
                          size="sm"
                          className="bg-[#0e77b7] hover:bg-[#0d6aa4]"
                          onClick={() =>
                            setPending({ transaction: tx, action: 'release' })
                          }
                        >
                          {t('transactions.release.title')}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      )}

      <div>
        {transactions.length > 0 && (
          <div className="flex justify-end mb-3 gap-3 items-center">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={hideReversed}
                onCheckedChange={v => setHideReversed(v === true)}
              />
              <span>{t('transactions.hideReversed')}</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={hideAccruals}
                onCheckedChange={v => setHideAccruals(v === true)}
              />
              <span>{t('transactions.hideAccruals')}</span>
            </label>
            <Button
              className="bg-[#0e77b7] hover:bg-[#0d6aa4]"
              onClick={() => navigate(`${listPath}/export`)}
            >
              {t('transactions.export')}
            </Button>
          </div>
        )}

        <div className="border rounded bg-white dark:bg-zinc-900">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">#</TableHead>
                <TableHead>{t('transactions.columns.id')}</TableHead>
                <TableHead>{t('transactions.columns.date')}</TableHead>
                <TableHead>{t('transactions.columns.externalId')}</TableHead>
                <TableHead>{t('transactions.columns.type')}</TableHead>
                <TableHead className="text-right">
                  {t('transactions.columns.debit')}
                </TableHead>
                <TableHead className="text-right">
                  {t('transactions.columns.credit')}
                </TableHead>
                <TableHead className="text-right">
                  {t('transactions.columns.balance')}
                </TableHead>
                <TableHead className="text-right">
                  {t('transactions.columns.actions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={9}>{t('transactions.loading')}</TableCell>
                </TableRow>
              ) : shown.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9}>{t('transactions.empty')}</TableCell>
                </TableRow>
              ) : (
                shown.map((tx, idx) => {
                  const strike = tx.reversed ? 'line-through text-zinc-400' : ''
                  return (
                    <TableRow key={tx.id}>
                      <TableCell>{idx + 1}</TableCell>
                      <TableCell className={strike}>{tx.id}</TableCell>
                      <TableCell className={strike}>
                        {formatDate(tx.date, i18n.language)}
                      </TableCell>
                      <TableCell className={strike}>
                        {tx.externalId || '—'}
                      </TableCell>
                      <TableCell className={strike}>
                        {tx.transactionType?.value ?? '—'}
                      </TableCell>
                      <TableCell
                        className={`text-right tabular-nums ${strike}`}
                      >
                        {isDebit(tx) ? money(tx.amount) : '—'}
                      </TableCell>
                      <TableCell
                        className={`text-right tabular-nums ${strike}`}
                      >
                        {isDebit(tx) ? '—' : money(tx.amount)}
                      </TableCell>
                      <TableCell
                        className={`text-right tabular-nums ${strike}`}
                      >
                        {money(tx.runningBalance)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => navigate(`${listPath}/${tx.id}`)}
                          >
                            {t('transactions.view')}
                          </Button>
                          <DropdownMenu
                            onOpenChange={open => {
                              if (open) checkTransfer(tx)
                            }}
                          >
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={t('transactions.moreActions', {
                                  id: tx.id,
                                })}
                              >
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {mayUndo &&
                                canUndoTransaction(tx, accountActive) && (
                                  <DropdownMenuItem
                                    onSelect={() =>
                                      setPending({
                                        transaction: tx,
                                        action: 'undo',
                                      })
                                    }
                                  >
                                    {t('transactions.undo.title')}
                                  </DropdownMenuItem>
                                )}
                              {mayUndoTransfer &&
                                accountActive &&
                                !tx.reversed &&
                                undoableTransfers[tx.id] && (
                                  <DropdownMenuItem
                                    onSelect={() =>
                                      setPending({
                                        transaction: tx,
                                        action: 'undoTransfer',
                                      })
                                    }
                                  >
                                    {t('transactions.undoTransfer.title')}
                                  </DropdownMenuItem>
                                )}
                              <DropdownMenuItem
                                onSelect={() =>
                                  navigate(`${listPath}/${tx.id}/receipt`)
                                }
                              >
                                {t('transactions.viewReceipt')}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onSelect={() =>
                                  navigate(
                                    `/accounting/journal-entries/transactions/view/S${tx.id}`
                                  )
                                }
                              >
                                {t('transactions.viewJournalEntries')}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {pending && (
        <SavingsTransactionActionDialog
          accountId={accountId}
          transaction={pending.transaction}
          action={pending.action}
          onClose={() => setPending(null)}
          onDone={() => {
            setPending(null)
            refresh()
            reload?.()
          }}
        />
      )}
    </div>
  )
}

const SavingProductTransactionTab = () => {
  const { accountId } = useParams()
  // Remount per account, so nothing of the previous one is kept.
  return <TransactionsTable key={accountId} accountId={Number(accountId)} />
}

export default SavingProductTransactionTab
