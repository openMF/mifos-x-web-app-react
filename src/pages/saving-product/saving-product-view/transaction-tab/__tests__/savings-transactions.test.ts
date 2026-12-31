/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { transferMock, loanMock, commandMock, postMock } = vi.hoisted(() => ({
  transferMock: vi.fn(),
  loanMock: vi.fn(),
  commandMock: vi.fn(),
  postMock: vi.fn(),
}))

vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))
vi.mock('@/lib/axios', () => ({ default: { post: postMock } }))
vi.mock('@/fineract-api', () => ({
  SavingsAccountTransactionsApi: class {
    adjustTransaction1 = commandMock
  },
  AccountTransfersApi: class {
    retrieveOne9 = transferMock
  },
  LoansApi: class {
    retrieveLoan = loanMock
  },
}))

import {
  canEditTransaction,
  canUndoTransaction,
  canUndoTransfer,
  isDebit,
  isOnHold,
  isPendingApproval,
  runTransactionAction,
  type SavingsTransaction,
} from '../savings-transactions'

const deposit: SavingsTransaction = {
  id: 5,
  date: [2026, 12, 4],
  amount: 100,
  transactionType: { deposit: true },
}
const withTransfer = { ...deposit, transfer: { id: 9 } }

beforeEach(() => {
  vi.clearAllMocks()
  commandMock.mockResolvedValue({ data: { resourceId: 5 } })
  postMock.mockResolvedValue({ data: { resourceId: 9 } })
})

describe('isDebit', () => {
  it('goes by the entry type when Fineract sends one', () => {
    expect(isDebit({ id: 1, entryType: 'DEBIT' })).toBe(true)
    expect(isDebit({ id: 1, entryType: 'CREDIT', transactionType: {} })).toBe(
      false
    )
  })

  it.each([
    'withdrawal',
    'feeDeduction',
    'overdraftInterest',
    'withholdTax',
    'escheat',
    'amountHold',
  ])('reads %s as a debit without an entry type', flag => {
    expect(isDebit({ id: 1, transactionType: { [flag]: true } })).toBe(true)
  })

  it('reads a deposit as a credit', () => {
    expect(isDebit(deposit)).toBe(false)
  })
})

describe('what a transaction allows', () => {
  it('edits only a deposit or withdrawal on an active account', () => {
    expect(canEditTransaction(deposit, true)).toBe(true)
    expect(canEditTransaction(deposit, false)).toBe(false)
    expect(canEditTransaction({ ...deposit, reversed: true }, true)).toBe(false)
    expect(canEditTransaction(withTransfer, true)).toBe(false)
    expect(
      canEditTransaction(
        { ...deposit, transactionType: { interestPosting: true } },
        true
      )
    ).toBe(false)
  })

  it('does not undo a reversed transaction, a reversal or one side of a transfer', () => {
    expect(canUndoTransaction(deposit, true)).toBe(true)
    // Fineract refuses it while the account is not active
    expect(canUndoTransaction(deposit, false)).toBe(false)
    expect(canUndoTransaction({ ...deposit, reversed: true }, true)).toBe(false)
    expect(canUndoTransaction({ ...deposit, isReversal: true }, true)).toBe(
      false
    )
    expect(canUndoTransaction(withTransfer, true)).toBe(false)
  })

  it('counts a hold as on hold until it is released or reversed', () => {
    const hold = { ...deposit, transactionType: { amountHold: true } }
    expect(isOnHold(hold)).toBe(true)
    expect(isOnHold({ ...hold, releaseTransactionId: 0 })).toBe(true)
    expect(isOnHold({ ...hold, releaseTransactionId: 8 })).toBe(false)
    expect(isOnHold({ ...hold, reversed: true })).toBe(false)
    expect(isOnHold(deposit)).toBe(false)
  })
})

describe('canUndoTransfer', () => {
  it('allows a withdrawal without asking Fineract', async () => {
    const tx = { ...withTransfer, transactionType: { withdrawal: true } }
    expect(await canUndoTransfer(tx)).toBe(true)
    expect(transferMock).not.toHaveBeenCalled()
  })

  it('refuses a reversed transfer or a transaction without one', async () => {
    expect(await canUndoTransfer(deposit)).toBe(false)
    expect(
      await canUndoTransfer({ ...deposit, transfer: { id: 9, reversed: true } })
    ).toBe(false)
  })

  it('allows a deposit that came from another savings account', async () => {
    transferMock.mockResolvedValue({ data: { fromAccountType: { id: 2 } } })
    expect(await canUndoTransfer(withTransfer)).toBe(true)
  })

  it.each([
    [true, false],
    [false, true],
  ])(
    'for a deposit from a loan, disbursement %s gives %s',
    async (disbursement, allowed) => {
      transferMock.mockResolvedValue({
        data: { fromAccountType: { id: 1 }, fromAccount: { id: 3 } },
      })
      loanMock.mockResolvedValue({
        data: {
          transactions: [{ transfer: { id: 9 }, type: { disbursement } }],
        },
      })
      expect(await canUndoTransfer(withTransfer)).toBe(allowed)
      expect(loanMock).toHaveBeenCalledWith(3, undefined, 'transactions')
    }
  )
})

describe('runTransactionAction', () => {
  it('undoes a transaction with its date and a zero amount', async () => {
    await runTransactionAction(225, deposit, 'undo')
    expect(commandMock).toHaveBeenCalledWith(
      225,
      5,
      {
        transactionDate: '2026-12-04',
        transactionAmount: 0,
        dateFormat: 'yyyy-MM-dd',
        locale: 'en',
      },
      'undo'
    )
  })

  it('releases a held amount', async () => {
    await runTransactionAction(225, deposit, 'release')
    expect(commandMock).toHaveBeenCalledWith(225, 5, {}, 'releaseAmount')
  })

  it('undoes the transfer, not the transaction', async () => {
    await runTransactionAction(225, withTransfer, 'undoTransfer')
    expect(postMock).toHaveBeenCalledWith(
      '/v1/accounttransfers/9',
      {},
      { params: { command: 'undo' } }
    )
    expect(commandMock).not.toHaveBeenCalled()
  })
})

describe('isPendingApproval', () => {
  it('knows a command that waits for a checker', () => {
    expect(isPendingApproval({ commandId: 4 })).toBe(true)
    expect(isPendingApproval({ rollbackTransaction: true })).toBe(true)
    expect(isPendingApproval({ commandId: 4, resourceId: 5 })).toBe(false)
    expect(isPendingApproval(undefined)).toBe(false)
  })
})
