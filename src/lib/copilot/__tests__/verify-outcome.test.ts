/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'

import type { ApprovalRequest } from '../events'
import {
  judgeLoan,
  parseCardDate,
  takeBaseline,
  verifyOutcome,
  type LoanSnapshot,
  type OutcomeSource,
} from '../verify-outcome'

const card = (
  tool: string,
  args: Record<string, unknown>
): ApprovalRequest => ({
  cardId: 'card-1',
  tool,
  args,
  rows: [],
  summary: '',
})

const repay = card('mifos_loan_repayment', {
  loanId: 3,
  transactionAmount: 300,
  transactionDate: '30 November 2026',
})

const loan = (overrides: Partial<LoanSnapshot> = {}): LoanSnapshot => ({
  clientId: 3,
  pendingApproval: false,
  waitingForDisbursal: false,
  active: true,
  transactions: [],
  ...overrides,
})

const repayment = (id: number, amount = 300, date = [2026, 11, 30]) => ({
  id,
  repayment: true,
  reversed: false,
  amount,
  date,
})

describe('judgeLoan', () => {
  it('finds a repayment of the amount and date on the card', () => {
    expect(
      judgeLoan(repay, loan({ transactions: [repayment(3)] }), {})
    ).toEqual({ status: 'ran', detail: '3' })
  })

  it('does not take an earlier repayment of the same amount for this one', () => {
    const earlier = loan({ transactions: [repayment(3)] })
    expect(judgeLoan(repay, earlier, { maxTransactionId: 3 })).toEqual({
      status: 'notRun',
    })
  })

  it('ignores reversed repayments, other amounts and other days', () => {
    const others = loan({
      transactions: [
        { ...repayment(4), reversed: true },
        repayment(5, 301),
        repayment(6, 300, [2026, 11, 29]),
        { ...repayment(7), repayment: false },
      ],
    })
    expect(judgeLoan(repay, others, {})).toEqual({ status: 'notRun' })
  })

  it('reads an approval or disbursement from the loan status', () => {
    const approve = card('mifos_loan_approve', { loanId: 1 })
    expect(judgeLoan(approve, loan({ pendingApproval: true }), {})).toEqual({
      status: 'notRun',
    })
    expect(judgeLoan(approve, loan({ active: false }), {})).toEqual({
      status: 'ran',
    })

    const disburse = card('mifos_loan_disburse', { loanId: 2 })
    expect(
      judgeLoan(
        disburse,
        loan({ waitingForDisbursal: true, active: false }),
        {}
      )
    ).toEqual({ status: 'notRun' })
    expect(judgeLoan(disburse, loan(), {})).toEqual({ status: 'ran' })
  })

  it('cannot judge a repayment with an amount or date it does not understand', () => {
    const odd = card('mifos_loan_repayment', {
      loanId: 3,
      transactionAmount: 'lots',
      transactionDate: '30 November 2026',
    })
    expect(judgeLoan(odd, loan(), {})).toEqual({ status: 'unknown' })
  })
})

describe('parseCardDate', () => {
  it('reads both date forms the gateway sends', () => {
    expect(parseCardDate('30 November 2026')).toEqual([2026, 11, 30])
    expect(parseCardDate('2026-11-30')).toEqual([2026, 11, 30])
    expect(parseCardDate('today')).toBeNull()
    expect(parseCardDate(20261130)).toBeNull()
  })
})

describe('verifyOutcome', () => {
  const source = (
    snapshot: LoanSnapshot,
    clientLoans: { id: number; pendingApproval: boolean }[] = []
  ): OutcomeSource => ({
    loan: async () => snapshot,
    clientLoans: async () => clientLoans,
  })

  it('names the client, so the officer can open the record', async () => {
    expect(
      await verifyOutcome(repay, source(loan({ transactions: [repayment(9)] })))
    ).toEqual({ status: 'ran', detail: '9', clientId: 3 })
  })

  it('finds a new loan application by comparing with the loans before', async () => {
    const create = card('mifos_loan_create', { clientId: 3, productId: 1 })
    const before = await takeBaseline(
      create,
      source(loan(), [{ id: 1, pendingApproval: false }])
    )
    const after = source(loan(), [
      { id: 1, pendingApproval: false },
      { id: 4, pendingApproval: true },
    ])
    expect(await verifyOutcome(create, after, before)).toEqual({
      status: 'ran',
      clientId: 3,
      detail: '4',
    })
    // Without knowing the loans before, a new one cannot be told apart.
    expect(await verifyOutcome(create, after)).toEqual({
      status: 'unknown',
      clientId: 3,
    })
  })

  it('says unknown for writes it cannot check, and when Fineract fails', async () => {
    const client = card('mifos_client_create', { firstname: 'Asha' })
    expect(await verifyOutcome(client, source(loan()))).toEqual({
      status: 'unknown',
    })
    const failing: OutcomeSource = {
      loan: async () => {
        throw new Error('offline')
      },
      clientLoans: async () => [],
    }
    expect(await verifyOutcome(repay, failing)).toEqual({ status: 'unknown' })
  })
})
