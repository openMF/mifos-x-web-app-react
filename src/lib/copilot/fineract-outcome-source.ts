/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { ClientApi, LoansApi } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import type { ClientLoan, LoanSnapshot, OutcomeSource } from './verify-outcome'

/**
 * Fields as Fineract actually sends them. The generated types say dates
 * are strings; on the wire they are [year, month, day], so they are read
 * loosely here and checked in `verify-outcome`.
 */
interface RawStatus {
  pendingApproval?: boolean
  waitingForDisbursal?: boolean
  active?: boolean
  closedObligationsMet?: boolean
  closedWrittenOff?: boolean
  closedRescheduled?: boolean
  overpaid?: boolean
}

interface RawLoan {
  clientId?: number
  status?: RawStatus
  transactions?: {
    id?: number
    type?: { repayment?: boolean }
    manuallyReversed?: boolean
    amount?: number
    date?: unknown
  }[]
}

interface RawAccounts {
  loanAccounts?: {
    id?: number
    clientId?: number
    productId?: number
    originalLoan?: number
    timeline?: { submittedOnDate?: unknown }
  }[]
}

/**
 * Reads loans and clients with the officer's own session, so Fineract's
 * permissions apply as they do everywhere else in the app.
 */
export function fineractOutcomeSource(): OutcomeSource {
  const loans = new LoansApi(getConfiguration())
  const clients = new ClientApi(getConfiguration())
  return {
    async loan(loanId): Promise<LoanSnapshot> {
      const { data } = await loans.retrieveLoan(
        loanId,
        false,
        'transactions',
        undefined,
        undefined,
        { timeout: 5000 }
      )
      return toSnapshot(data as unknown as RawLoan)
    },
    async clientLoans(clientId): Promise<ClientLoan[]> {
      const { data } = await clients.retrieveAssociatedAccounts(clientId, {
        timeout: 5000,
      })
      return ((data as unknown as RawAccounts).loanAccounts ?? [])
        .filter(loan => typeof loan.id === 'number')
        .map(loan => ({
          id: loan.id as number,
          clientId: loan.clientId ?? clientId,
          productId: loan.productId,
          principal: loan.originalLoan,
          submittedOnDate: asDate(loan.timeline?.submittedOnDate),
        }))
    },
  }
}

export function toSnapshot(raw: RawLoan): LoanSnapshot {
  return {
    clientId: raw.clientId,
    pendingApproval: raw.status?.pendingApproval === true,
    waitingForDisbursal: raw.status?.waitingForDisbursal === true,
    active: raw.status?.active === true,
    closedAfterApproval: !!(
      raw.status?.closedObligationsMet ||
      raw.status?.closedWrittenOff ||
      raw.status?.closedRescheduled ||
      raw.status?.overpaid
    ),
    transactions: (raw.transactions ?? [])
      .filter(tx => typeof tx.id === 'number')
      .map(tx => ({
        id: tx.id as number,
        repayment: tx.type?.repayment === true,
        reversed: tx.manuallyReversed === true,
        amount: Number(tx.amount ?? NaN),
        date: asDate(tx.date),
      })),
  }
}

function asDate(value: unknown): number[] | undefined {
  return Array.isArray(value) &&
    value.length === 3 &&
    value.every(Number.isInteger)
    ? value
    : undefined
}
