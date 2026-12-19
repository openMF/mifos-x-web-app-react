/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { ApprovalRequest } from './events'

/**
 * Whether a write the officer approved actually ran, read from Fineract
 * itself. Used when the answer to a decision never came back (a timeout, a
 * dropped connection, a proxy error): the write may or may not have run,
 * and asking again could record it twice. Fineract is the record, so the
 * panel asks it instead of guessing.
 *
 * - `ran`: Fineract shows the change. Asking again would repeat it.
 * - `notRun`: No matching change was visible at the time of the check.
 * - `unknown`: this write cannot be told apart automatically, or Fineract
 *   could not be read; the officer checks by hand.
 */
export type Verification =
  | { status: 'ran'; clientId?: number; detail?: string }
  | { status: 'notRun'; clientId?: number }
  | { status: 'unknown'; clientId?: number }

/** What the check needs from a loan, as Fineract reports it. */
export interface LoanSnapshot {
  clientId?: number
  pendingApproval: boolean
  waitingForDisbursal: boolean
  active: boolean
  closedAfterApproval?: boolean
  transactions: LoanTransaction[]
}

export interface LoanTransaction {
  id: number
  repayment: boolean
  reversed: boolean
  amount: number
  /** As Fineract sends dates: [year, month, day]. */
  date?: number[]
}

/** The loans a client has, for telling whether a new one was created. */
export interface ClientLoan {
  id: number
  clientId: number
  productId?: number
  principal?: number
  submittedOnDate?: number[]
}

/** How the check reads Fineract; replaced in tests. */
export interface OutcomeSource {
  loan(loanId: number): Promise<LoanSnapshot>
  clientLoans(clientId: number): Promise<ClientLoan[]>
}

/**
 * What the loan looked like when the card was shown, before the decision.
 * Without it a repayment of the same amount made earlier the same day
 * could be taken for this one.
 */
export interface Baseline {
  maxTransactionId?: number | null
  loanIds?: number[]
}

/** The writes this check understands; anything else is `unknown`. */
export function canVerify(tool: string): boolean {
  return [
    'mifos_loan_repayment',
    'mifos_loan_approve',
    'mifos_loan_disburse',
    'mifos_loan_create',
  ].includes(tool)
}

export function needsBaseline(tool: string): boolean {
  return tool === 'mifos_loan_create' || tool === 'mifos_loan_repayment'
}

/** Read what the loan or client looks like now, to compare with later. */
export async function takeBaseline(
  approval: ApprovalRequest,
  source: OutcomeSource
): Promise<Baseline> {
  const loanId = numberArg(approval.args.loanId)
  const clientId = numberArg(approval.args.clientId)
  if (approval.tool === 'mifos_loan_create' && clientId !== undefined) {
    const loans = await source.clientLoans(clientId)
    return { loanIds: loans.map(loan => loan.id) }
  }
  if (loanId !== undefined && approval.tool === 'mifos_loan_repayment') {
    const loan = await source.loan(loanId)
    return { maxTransactionId: maxId(loan.transactions) }
  }
  return {}
}

/** Ask Fineract whether the approved write ran. Never throws. */
export async function verifyOutcome(
  approval: ApprovalRequest,
  source: OutcomeSource,
  baseline: Baseline = {}
): Promise<Verification> {
  const loanId = numberArg(approval.args.loanId)
  const clientId = numberArg(approval.args.clientId)
  try {
    if (approval.tool === 'mifos_loan_create') {
      if (clientId === undefined || !baseline.loanIds) {
        return { status: 'unknown', clientId }
      }
      const productId = numberArg(approval.args.productId)
      const principal = Number(approval.args.principal)
      const date = parseCardDate(approval.args.submittedOnDate)
      if (
        productId === undefined ||
        !Number.isFinite(principal) ||
        principal <= 0 ||
        !date
      ) {
        return { status: 'unknown', clientId }
      }
      const previousIds = new Set(baseline.loanIds)
      const loans = await source.clientLoans(clientId)
      const candidates = loans.filter(
        loan =>
          !previousIds.has(loan.id) &&
          loan.clientId === clientId &&
          (loan.productId === undefined || loan.productId === productId) &&
          (loan.principal === undefined || loan.principal === principal) &&
          (loan.submittedOnDate === undefined ||
            sameDay(loan.submittedOnDate, date))
      )
      if (!candidates.length) return { status: 'notRun', clientId }
      const [created] = candidates
      return candidates.length === 1 &&
        created.productId === productId &&
        created.principal === principal &&
        sameDay(created.submittedOnDate, date)
        ? { status: 'ran', clientId, detail: String(created.id) }
        : { status: 'unknown', clientId }
    }
    if (loanId === undefined || !canVerify(approval.tool)) {
      return { status: 'unknown' }
    }
    const loan = await source.loan(loanId)
    return { ...judgeLoan(approval, loan, baseline), clientId: loan.clientId }
  } catch {
    return { status: 'unknown', clientId }
  }
}

/** The rules, given the loan as it is now. Pure, so every case is tested. */
export function judgeLoan(
  approval: ApprovalRequest,
  loan: LoanSnapshot,
  baseline: Baseline
): Verification {
  switch (approval.tool) {
    case 'mifos_loan_approve':
      if (loan.pendingApproval) return { status: 'notRun' }
      return loan.waitingForDisbursal || loan.active || loan.closedAfterApproval
        ? { status: 'ran' }
        : { status: 'unknown' }
    case 'mifos_loan_disburse':
      if (loan.waitingForDisbursal) return { status: 'notRun' }
      return loan.active || loan.closedAfterApproval
        ? { status: 'ran' }
        : { status: 'unknown' }
    case 'mifos_loan_repayment': {
      const amount = Number(approval.args.transactionAmount)
      const date = parseCardDate(approval.args.transactionDate)
      if (!Number.isFinite(amount) || !date) return { status: 'unknown' }
      // null means a successful read with no transactions. undefined means no baseline.
      if (baseline.maxTransactionId === undefined) return { status: 'unknown' }
      const after = baseline.maxTransactionId ?? -Infinity
      const matches = loan.transactions.filter(
        tx =>
          tx.repayment &&
          !tx.reversed &&
          tx.id > after &&
          Math.abs(tx.amount - amount) < 0.005 &&
          sameDay(tx.date, date)
      )
      if (matches.length === 1)
        return { status: 'ran', detail: String(matches[0].id) }
      if (matches.length > 1) return { status: 'unknown' }
      return { status: 'notRun' }
    }
    default:
      return { status: 'unknown' }
  }
}

/**
 * Dates on cards are as the gateway resolved them for Fineract: "30
 * November 2026" (its `dd MMMM yyyy`), or `yyyy-MM-dd`.
 */
export function parseCardDate(raw: unknown): [number, number, number] | null {
  if (typeof raw !== 'string') return null
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (iso) return [Number(iso[1]), Number(iso[2]), Number(iso[3])]
  const long = raw.trim().match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/)
  if (!long) return null
  const month = MONTHS.indexOf(long[2].toLowerCase()) + 1
  return month ? [Number(long[3]), month, Number(long[1])] : null
}

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]

function sameDay(a: number[] | undefined, b: [number, number, number]) {
  return !!a && a[0] === b[0] && a[1] === b[1] && a[2] === b[2]
}

function maxId(transactions: LoanTransaction[]): number | null {
  return transactions.length
    ? transactions.reduce((max, tx) => Math.max(max, tx.id), 0)
    : null
}

function numberArg(raw: unknown): number | undefined {
  const value = typeof raw === 'string' ? Number(raw) : raw
  return typeof value === 'number' && Number.isInteger(value)
    ? value
    : undefined
}
