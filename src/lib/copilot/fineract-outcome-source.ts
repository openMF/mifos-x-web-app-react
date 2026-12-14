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
  loanAccounts?: { id?: number; status?: RawStatus }[]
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
      const { data } = await loans.retrieveLoan(loanId, false, 'transactions')
      return toSnapshot(data as unknown as RawLoan)
    },
    async clientLoans(clientId): Promise<ClientLoan[]> {
      const { data } = await clients.retrieveAssociatedAccounts(clientId)
      return ((data as unknown as RawAccounts).loanAccounts ?? [])
        .filter(loan => typeof loan.id === 'number')
        .map(loan => ({
          id: loan.id as number,
          pendingApproval: loan.status?.pendingApproval === true,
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
    transactions: (raw.transactions ?? [])
      .filter(tx => typeof tx.id === 'number')
      .map(tx => ({
        id: tx.id as number,
        repayment: tx.type?.repayment === true,
        reversed: tx.manuallyReversed === true,
        amount: Number(tx.amount ?? NaN),
        date:
          Array.isArray(tx.date) && tx.date.every(n => typeof n === 'number')
            ? (tx.date as number[])
            : undefined,
      })),
  }
}
