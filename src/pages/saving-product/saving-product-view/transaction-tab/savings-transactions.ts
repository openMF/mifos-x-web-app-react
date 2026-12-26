/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useOutletContext } from 'react-router-dom'

import {
  AccountTransfersApi,
  LoansApi,
  SavingsAccountTransactionsApi,
  type SavingsAccountData,
  type SavingsAccountTransactionEnumData,
} from '@/fineract-api'
import fineract from '@/lib/axios'
import { dateArrayToInputValue } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'

const transactionsApi = new SavingsAccountTransactionsApi(getConfiguration())
const transfersApi = new AccountTransfersApi(getConfiguration())
const loansApi = new LoansApi(getConfiguration())

export const SAVINGS_TRANSACTION_PERMISSIONS = {
  edit: 'ADJUSTTRANSACTION_SAVINGSACCOUNT',
  undo: 'UNDOTRANSACTION_SAVINGSACCOUNT',
  undoTransfer: 'UNDO_ACCOUNTTRANSFER',
  release: 'RELEASEAMOUNT_SAVINGSACCOUNT',
} as const

export interface SavingsPaymentDetail {
  paymentType?: { id?: number; name?: string }
  accountNumber?: string
  checkNumber?: string
  routingCode?: string
  receiptNumber?: string
  bankNumber?: string
}

/**
 * A savings transaction as Fineract sends it. The generated
 * SavingsAccountTransactionData types dates as strings and lists request
 * fields and Java getters that are not in the response.
 */
export interface SavingsTransaction {
  id: number
  accountId?: number
  date?: number[] | string
  submittedOnDate?: number[] | string
  externalId?: string
  transactionType?: SavingsAccountTransactionEnumData
  /** Not sent by older Fineract versions. */
  entryType?: string
  amount?: number
  runningBalance?: number
  currency?: { code?: string; displayLabel?: string; decimalPlaces?: number }
  reversed?: boolean
  /** The entry that reverses another transaction. */
  isReversal?: boolean
  note?: string
  /** Why the amount of a hold transaction is on hold. */
  reasonForBlock?: string
  /** Set on a hold transaction once its amount was released. */
  releaseTransactionId?: number
  transfer?: {
    id?: number
    reversed?: boolean
    transferDescription?: string
  }
  paymentDetailData?: SavingsPaymentDetail
  paymentTypeOptions?: Array<{ id?: number; name?: string }>
}

/** What the savings account view gives its tabs. */
export interface SavingsTransactionsContext {
  account?: SavingsAccountData
  /** Loads the account again, after a transaction changed its balance. */
  reload?: () => unknown
  /** The last load of the account failed. */
  loadFailed?: boolean
  /**
   * Whether requests still go to the server and tenant the account was
   * loaded from. Another tab can sign in to a different one, where the same
   * ids belong to other records, so it is checked before every command.
   */
  isSameTarget?: () => boolean
}

export const useSavingsTransactionsContext = (): SavingsTransactionsContext =>
  useOutletContext<SavingsTransactionsContext | undefined>() ?? {}

/** Whether the transaction takes money out of the available balance. */
export const isDebit = ({
  transactionType: type,
  entryType,
}: SavingsTransaction): boolean => {
  const entry = entryType ?? type?.entryType
  if (entry) return entry.toUpperCase() === 'DEBIT'
  return Boolean(
    type?.withdrawal ||
    type?.feeDeduction ||
    type?.overdraftInterest ||
    type?.withholdTax ||
    type?.escheat ||
    type?.amountHold
  )
}

export const isAccrual = ({ transactionType: type }: SavingsTransaction) =>
  Boolean(
    type?.accrual || type?.code === 'savingsAccountTransactionType.accrual'
  )

/** A hold transaction whose amount is still on hold. */
export const isOnHold = (transaction: SavingsTransaction) =>
  Boolean(
    transaction.transactionType?.amountHold &&
    !transaction.reversed &&
    !transaction.releaseTransactionId
  )

const isTransfer = (transaction: SavingsTransaction) =>
  transaction.transfer?.id != null

/**
 * Fineract edits only a deposit or withdrawal that is not reversed and not
 * part of a transfer, and only while the account is active.
 */
export const canEditTransaction = (
  transaction: SavingsTransaction,
  accountActive: boolean
) =>
  accountActive &&
  !transaction.reversed &&
  !transaction.isReversal &&
  !isTransfer(transaction) &&
  Boolean(
    transaction.transactionType?.deposit ||
    transaction.transactionType?.withdrawal
  )

/**
 * Fineract undoes a transaction only while the account is active. One side of
 * a transfer is not undone on its own; see canUndoTransfer.
 */
export const canUndoTransaction = (
  transaction: SavingsTransaction,
  accountActive: boolean
) =>
  accountActive &&
  !transaction.reversed &&
  !transaction.isReversal &&
  !isTransfer(transaction)

const LOAN_ACCOUNT_TYPE_ID = 1

/**
 * Whether the account transfer the transaction belongs to can be undone.
 * Fineract refuses to undo a loan disbursed to a savings account, so for a
 * deposit that came from a loan the loan side of the transfer is checked.
 */
export const canUndoTransfer = async (
  transaction: SavingsTransaction
): Promise<boolean> => {
  const transferId = transaction.transfer?.id
  if (
    transferId == null ||
    transaction.reversed ||
    transaction.isReversal ||
    transaction.transfer?.reversed
  ) {
    return false
  }
  if (!transaction.transactionType?.deposit) return true

  const { data: transfer } = await transfersApi.retrieveOne9(transferId)
  if (transfer.fromAccountType?.id !== LOAN_ACCOUNT_TYPE_ID) return true
  const loanId = transfer.fromAccount?.id
  if (loanId == null) return false

  const loan = await loansApi.retrieveLoan(loanId, undefined, 'transactions')
  const loanTransactions = (loan.data.transactions ?? []) as Array<{
    transfer?: { id?: number; reversed?: boolean }
    type?: { disbursement?: boolean; code?: string }
    manuallyReversed?: boolean
  }>
  const loanSide = loanTransactions.find(t => t.transfer?.id === transferId)
  return Boolean(
    loanSide &&
    !loanSide.transfer?.reversed &&
    !loanSide.manuallyReversed &&
    !loanSide.type?.disbursement &&
    loanSide.type?.code !== 'loanTransactionType.disbursement'
  )
}

export const transactionDateInputValue = (date?: number[] | string) =>
  Array.isArray(date) ? dateArrayToInputValue(date) : (date ?? '')

/** One transaction; with the template it also has the payment types. */
export const fetchSavingsTransaction = async (
  accountId: number,
  transactionId: number,
  template = false
): Promise<SavingsTransaction> => {
  const res = await transactionsApi.retrieveOne24(
    accountId,
    transactionId,
    template ? { params: { template: true } } : undefined
  )
  return res.data as unknown as SavingsTransaction
}

/** POST /savingsaccounts/{id}/transactions/{transactionId}?command=<command> */
export const runTransactionCommand = async (
  accountId: number,
  transactionId: number,
  command: 'undo' | 'modify' | 'releaseAmount',
  payload: Record<string, unknown> = {}
): Promise<unknown> => {
  // the generated request type only has the bulk reversal field
  const res = await transactionsApi.adjustTransaction1(
    accountId,
    transactionId,
    payload,
    command
  )
  return res.data
}

export type SavingsTransactionAction = 'undo' | 'undoTransfer' | 'release'

/** Runs an action that needs no input beyond a confirmation. */
export const runTransactionAction = async (
  accountId: number,
  transaction: SavingsTransaction,
  action: SavingsTransactionAction
): Promise<unknown> => {
  switch (action) {
    case 'undo':
      return runTransactionCommand(accountId, transaction.id, 'undo', {
        transactionDate: transactionDateInputValue(transaction.date),
        transactionAmount: 0,
        dateFormat: 'yyyy-MM-dd',
        locale: 'en',
      })
    case 'release':
      return runTransactionCommand(accountId, transaction.id, 'releaseAmount')
    case 'undoTransfer': {
      // the generated client does not have this command
      const res = await fineract.post(
        `/v1/accounttransfers/${transaction.transfer?.id}`,
        {},
        { params: { command: 'undo' } }
      )
      return res.data
    }
  }
}

/**
 * Whether Fineract stored the command for a checker instead of running it,
 * which it does when maker-checker is on for the task.
 */
export const isPendingApproval = (response: unknown): boolean => {
  if (!response || typeof response !== 'object') return false
  const { resourceId, commandId, rollbackTransaction } = response as {
    resourceId?: unknown
    commandId?: unknown
    rollbackTransaction?: unknown
  }
  return (
    rollbackTransaction === true || (commandId != null && resourceId == null)
  )
}
