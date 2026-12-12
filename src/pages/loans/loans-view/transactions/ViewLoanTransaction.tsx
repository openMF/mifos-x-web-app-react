/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  LoansApi,
  LoanTransactionsApi,
  type GetLoansLoanIdTransactionsTransactionIdResponse,
  type GetLoansType,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { formatDate } from '@/lib/date-utils'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useAccountBreadcrumbs } from '@/components/custom/breadcrumbs/accountBreadcrumbs'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'

const loanTransactionsApi = new LoanTransactionsApi(getConfiguration())
const loansApi = new LoansApi(getConfiguration())

type ExtendedTransactionDetail =
  GetLoansLoanIdTransactionsTransactionIdResponse & {
    officeName?: string
    type?: GetLoansType & {
      value?: string
      reAge?: boolean
      reAmortize?: boolean
    }
    date?: string | number[]
    reversedOnDate?: string | number[]
    submittedOnDate?: string | number[]
    transactionRelations?: Array<{ relationType?: string }>
    paymentDetailData?: {
      paymentType?: { name?: string }
      accountNumber?: string
      checkNumber?: string
      routingCode?: string
      receiptNumber?: string
      bankNumber?: string
    }
  }

/**
 * Loan transaction type IDs accepted by Fineract's adjust command
 * (`POST /loans/{loanId}/transactions/{transactionId}`), mirroring Angular's
 * `canReverseLoanTransaction` helper and Fineract's
 * `LoanAdjustmentServiceImpl#adjustExistingTransaction`.
 */
const REVERSIBLE_TRANSACTION_TYPE_IDS = new Set([
  2, // REPAYMENT
  4, // WAIVE_INTEREST
  9, // WAIVE_CHARGES
  10, // ACCRUAL
  20, // CREDIT_BALANCE_REFUND
  21, // MERCHANT_ISSUED_REFUND
  22, // PAYOUT_REFUND
  23, // GOODWILL_CREDIT
  24, // CHARGE_REFUND
  25, // CHARGEBACK
  26, // CHARGE_ADJUSTMENT
  28, // DOWN_PAYMENT
  31, // INTEREST_PAYMENT_WAIVER
  32, // ACCRUAL_ACTIVITY
  34, // ACCRUAL_ADJUSTMENT
  35, // CAPITALIZED_INCOME
  37, // CAPITALIZED_INCOME_ADJUSTMENT
  40, // BUY_DOWN_FEE
  41, // BUY_DOWN_FEE_ADJUSTMENT
])

/**
 * Fineract reverses a chargeback only on a loan with a progressive schedule,
 * like Angular's `loanAllowsReversal`.
 */
const CHARGEBACK_TYPE_ID = 25

function canUndoLoanTransaction(
  transaction: ExtendedTransactionDetail | null,
  isReversed: boolean,
  loanScheduleTypeCode: string | undefined
): transaction is ExtendedTransactionDetail {
  if (!transaction || isReversed) return false
  if (
    transaction.type?.id === CHARGEBACK_TYPE_ID &&
    loanScheduleTypeCode !== 'PROGRESSIVE'
  ) {
    return false
  }
  if (transaction.type?.reAge || transaction.type?.reAmortize) return false
  if (
    transaction.transactionRelations?.some(
      relation => relation.relationType === 'CHARGEBACK'
    )
  ) {
    return false
  }
  return (
    typeof transaction.type?.id === 'number' &&
    REVERSIBLE_TRANSACTION_TYPE_IDS.has(transaction.type.id)
  )
}

const MONTHS = [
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

function toFineractDate(dateValue?: string | number[]): string {
  if (Array.isArray(dateValue) && dateValue.length >= 3) {
    const [y, m, d] = dateValue
    return `${String(d).padStart(2, '0')} ${MONTHS[(m || 1) - 1] ?? 'January'} ${y}`
  }
  if (typeof dateValue === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dateValue)) {
    const [y, m, d] = dateValue.slice(0, 10).split('-').map(Number)
    return `${String(d).padStart(2, '0')} ${MONTHS[(m || 1) - 1] ?? 'January'} ${y}`
  }
  const now = new Date()
  return `${String(now.getDate()).padStart(2, '0')} ${MONTHS[now.getMonth()]} ${now.getFullYear()}`
}

const ViewLoanTransaction = () => {
  const { clientId, groupId, loanId, transactionId } = useParams()
  const navigate = useNavigate()
  const breadcrumbs = useAccountBreadcrumbs()

  const [transaction, setTransaction] =
    useState<ExtendedTransactionDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [undoOpen, setUndoOpen] = useState(false)
  const [undoing, setUndoing] = useState(false)
  const [loanScheduleTypeCode, setLoanScheduleTypeCode] = useState<
    string | undefined
  >(undefined)
  const activeKeyRef = useRef<string>('')
  const visitRef = useRef(0)

  const backToTransactions = () => {
    if (groupId && loanId) {
      navigate(`/groups/${groupId}/loans-accounts/${loanId}/transactions`)
    } else if (clientId && loanId) {
      navigate(`/clients/${clientId}/loans-accounts/${loanId}/transactions`)
    } else {
      navigate(-1)
    }
  }

  useEffect(() => {
    const key = `${loanId ?? ''}:${transactionId ?? ''}`
    activeKeyRef.current = key
    visitRef.current += 1
    setTransaction(null)
    setLoanScheduleTypeCode(undefined)
    setError(null)
    setUndoOpen(false)
    setUndoing(false)

    if (!loanId || !transactionId) {
      setLoading(false)
      setError('Missing loan or transaction identifier.')
      return
    }

    let ignore = false
    setLoading(true)
    ;(async () => {
      try {
        const res = await loanTransactionsApi.retrieveTransaction(
          Number(loanId),
          Number(transactionId)
        )
        if (ignore) return
        const detail = res.data as ExtendedTransactionDetail
        setTransaction(detail)
        // only a chargeback depends on the loan's schedule type
        if (detail.type?.id === CHARGEBACK_TYPE_ID) {
          try {
            const loanRes = await loansApi.retrieveLoan(Number(loanId))
            if (!ignore) {
              setLoanScheduleTypeCode(loanRes.data.loanScheduleType?.code)
            }
          } catch (loanErr) {
            if (!ignore) {
              console.error('Failed to fetch loan schedule type', loanErr)
            }
          }
        }
      } catch (err) {
        if (!ignore) {
          console.error('Failed to fetch loan transaction', err)
          setError('Failed to load transaction details.')
        }
      } finally {
        if (!ignore) {
          setLoading(false)
        }
      }
    })()

    return () => {
      ignore = true
      activeKeyRef.current = ''
    }
  }, [loanId, transactionId])

  const handleUndo = async () => {
    if (!loanId || !transactionId || undoing) return
    const key = `${loanId}:${transactionId}`
    const visit = visitRef.current
    setUndoing(true)
    setError(null)
    try {
      await loanTransactionsApi.adjustLoanTransaction(
        Number(loanId),
        Number(transactionId),
        {
          transactionAmount: 0,
          transactionDate: toFineractDate(transaction?.date),
          dateFormat: 'dd MMMM yyyy',
          locale: 'en',
        }
      )
      if (activeKeyRef.current !== key || visitRef.current !== visit) return
      setUndoOpen(false)
      backToTransactions()
    } catch (err) {
      if (activeKeyRef.current !== key || visitRef.current !== visit) return
      console.error('Failed to undo loan transaction', err)
      setUndoOpen(false)
      setError('Failed to undo transaction.')
      setUndoing(false)
    }
  }

  const currencyCode = transaction?.currency?.code ?? 'USD'
  const formatMoney = (value: number | null | undefined) =>
    value == null
      ? '—'
      : new Intl.NumberFormat(undefined, {
          style: 'currency',
          currency: currencyCode,
          minimumFractionDigits: 2,
        }).format(value)

  const isReversed = Boolean(
    transaction?.manuallyReversed || transaction?.reversedOnDate
  )

  const payment = transaction?.paymentDetailData
  const hasPaymentDetails = Boolean(
    payment?.paymentType?.name ||
    payment?.accountNumber ||
    payment?.checkNumber ||
    payment?.routingCode ||
    payment?.receiptNumber ||
    payment?.bankNumber
  )

  return (
    <div className="min-h-screen px-6 py-10 max-w-5xl mx-auto text-[15px]">
      <AppBreadCrumbs items={breadcrumbs} />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold">
            Transaction #{transaction?.id ?? transactionId}
          </h1>
          {transaction && (
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                isReversed
                  ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
              }`}
            >
              {isReversed ? 'Reversed' : 'Completed'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={backToTransactions}>
            Back to Transactions
          </Button>
          {canUndoLoanTransaction(
            transaction,
            isReversed,
            loanScheduleTypeCode
          ) && (
            <AlertDialog
              open={undoOpen}
              onOpenChange={open => {
                if (!undoing) setUndoOpen(open)
              }}
            >
              <AlertDialogTrigger asChild>
                <Button variant="destructive" disabled={undoing}>
                  {undoing ? 'Undoing…' : 'Undo Transaction'}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Undo Transaction</AlertDialogTitle>
                  <AlertDialogDescription>
                    Are you sure you want to undo transaction #
                    {transaction.id ?? transactionId}? This action reverses the
                    transaction in Fineract.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={undoing}>
                    Cancel
                  </AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-red-600 hover:bg-red-700 text-white"
                    disabled={undoing}
                    onClick={e => {
                      e.preventDefault()
                      handleUndo()
                    }}
                  >
                    {undoing ? 'Undoing…' : 'Confirm'}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </div>

      {loading && (
        <div className="text-sm text-zinc-600 dark:text-zinc-300">Loading…</div>
      )}

      {error && (
        <div className="mb-6 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300">
          {error}
        </div>
      )}

      {!loading && transaction && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm p-6">
            <h2 className="text-lg font-medium mb-4">Transaction Summary</h2>
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 text-sm">
              <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                <dt className="text-zinc-500 dark:text-zinc-400">
                  Transaction ID
                </dt>
                <dd className="font-medium">{transaction.id ?? '—'}</dd>
              </div>
              <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                <dt className="text-zinc-500 dark:text-zinc-400">Type</dt>
                <dd className="font-medium">
                  {transaction.type?.value ?? '—'}
                </dd>
              </div>
              <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                <dt className="text-zinc-500 dark:text-zinc-400">
                  Transaction Date
                </dt>
                <dd className="font-medium">{formatDate(transaction.date)}</dd>
              </div>
              <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                <dt className="text-zinc-500 dark:text-zinc-400">Currency</dt>
                <dd className="font-medium">
                  {transaction.currency?.displayLabel ??
                    transaction.currency?.code ??
                    '—'}
                </dd>
              </div>
              <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                <dt className="text-zinc-500 dark:text-zinc-400">Amount</dt>
                <dd className="font-semibold">
                  {formatMoney(transaction.amount)}
                </dd>
              </div>
              <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                <dt className="text-zinc-500 dark:text-zinc-400">
                  Outstanding Balance
                </dt>
                <dd className="font-medium">
                  {formatMoney(transaction.outstandingLoanBalance)}
                </dd>
              </div>
              <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                <dt className="text-zinc-500 dark:text-zinc-400">
                  External ID
                </dt>
                <dd className="font-medium">{transaction.externalId || '—'}</dd>
              </div>
              <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                <dt className="text-zinc-500 dark:text-zinc-400">
                  Submitted On
                </dt>
                <dd className="font-medium">
                  {formatDate(transaction.submittedOnDate)}
                </dd>
              </div>
              {transaction.reversedOnDate && (
                <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                  <dt className="text-zinc-500 dark:text-zinc-400">
                    Reversed On
                  </dt>
                  <dd className="font-medium">
                    {formatDate(transaction.reversedOnDate)}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm p-6">
            <h2 className="text-lg font-medium mb-4">Transaction Breakdown</h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-8 gap-y-3 text-sm">
              <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                <dt className="text-zinc-500 dark:text-zinc-400">Principal</dt>
                <dd className="font-medium">
                  {formatMoney(transaction.principalPortion)}
                </dd>
              </div>
              <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                <dt className="text-zinc-500 dark:text-zinc-400">Interest</dt>
                <dd className="font-medium">
                  {formatMoney(transaction.interestPortion)}
                </dd>
              </div>
              <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                <dt className="text-zinc-500 dark:text-zinc-400">Fees</dt>
                <dd className="font-medium">
                  {formatMoney(transaction.feeChargesPortion)}
                </dd>
              </div>
              <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                <dt className="text-zinc-500 dark:text-zinc-400">Penalties</dt>
                <dd className="font-medium">
                  {formatMoney(transaction.penaltyChargesPortion)}
                </dd>
              </div>
              <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                <dt className="text-zinc-500 dark:text-zinc-400">
                  Overpayment
                </dt>
                <dd className="font-medium">
                  {formatMoney(transaction.overpaymentPortion)}
                </dd>
              </div>
              <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                <dt className="text-zinc-500 dark:text-zinc-400">
                  Unrecognized Income
                </dt>
                <dd className="font-medium">
                  {formatMoney(transaction.unrecognizedIncomePortion)}
                </dd>
              </div>
            </dl>
          </div>

          {hasPaymentDetails && (
            <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm p-6">
              <h2 className="text-lg font-medium mb-4">Payment Details</h2>
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 text-sm">
                {payment?.paymentType?.name && (
                  <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                    <dt className="text-zinc-500 dark:text-zinc-400">
                      Payment Type
                    </dt>
                    <dd className="font-medium">{payment.paymentType.name}</dd>
                  </div>
                )}
                {payment?.accountNumber && (
                  <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                    <dt className="text-zinc-500 dark:text-zinc-400">
                      Account Number
                    </dt>
                    <dd className="font-medium">{payment.accountNumber}</dd>
                  </div>
                )}
                {payment?.checkNumber && (
                  <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                    <dt className="text-zinc-500 dark:text-zinc-400">
                      Cheque Number
                    </dt>
                    <dd className="font-medium">{payment.checkNumber}</dd>
                  </div>
                )}
                {payment?.routingCode && (
                  <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                    <dt className="text-zinc-500 dark:text-zinc-400">
                      Routing Code
                    </dt>
                    <dd className="font-medium">{payment.routingCode}</dd>
                  </div>
                )}
                {payment?.receiptNumber && (
                  <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                    <dt className="text-zinc-500 dark:text-zinc-400">
                      Receipt Number
                    </dt>
                    <dd className="font-medium">{payment.receiptNumber}</dd>
                  </div>
                )}
                {payment?.bankNumber && (
                  <div className="flex justify-between border-b border-zinc-100 dark:border-zinc-700 pb-2">
                    <dt className="text-zinc-500 dark:text-zinc-400">
                      Bank Number
                    </dt>
                    <dd className="font-medium">{payment.bankNumber}</dd>
                  </div>
                )}
              </dl>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default ViewLoanTransaction
