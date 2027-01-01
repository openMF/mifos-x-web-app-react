/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

export type FineractId = string | number

export type BaseTellerCategory =
  | 'customer'
  | 'cash-drawer'
  | 'vault-banks'
  | 'consultations'
  | 'closings'

export type RegisterState = 'open' | 'not-opened' | 'completed' | 'unknown'

export type FrequentShortcut = 'F2' | 'F3' | 'F4' | 'F5'

export interface FrequentOperationSlot {
  shortcut: FrequentShortcut
  operationId: string
}

export interface BaseTellerWorkflow {
  id: string
  /** Translation key under the `organization` namespace. */
  labelKey: string
  /** Translation key under the `organization` namespace. */
  descriptionKey: string
  /** Translation key holding comma-separated search synonyms. */
  termsKey: string
  iconName: string
  /** Required permission string (used for documentation and default check). */
  permission: string
  route: string
  category: BaseTellerCategory
  /**
   * Optional custom authorization check mirroring Angular route guards whose
   * rules require multiple permissions or ignore aggregate read flags.
   */
  authorize?: (permissions: readonly string[]) => boolean
  /** True only when the React route for this workflow is already implemented. */
  implemented: boolean
  /** True only when the backend rejects the operation unless the register is open. */
  requiresOpenSession?: boolean
  /** True for closing workflows that require confirmation before navigating. */
  requiresConfirmation?: boolean
  /** Red emphasis for cash leaving the branch. */
  emphasis?: 'danger'
  /** Optional Jira reference for excluded/tracked modules (e.g. MXWAR-147). */
  trackedBy?: string
}

export type WorkflowAvailability =
  | { enabled: true }
  | { enabled: false; reasonKey: string }

export interface TellerOption {
  id: FineractId
  name?: string
  officeName?: string
  status?: string
}

export interface CashierOption {
  id: FineractId
  tellerId?: FineractId
  tellerName?: string
  staffId?: FineractId | null
  staffName?: string
  cashierName?: string
  officeName?: string | null
  startDate?: string | number[] | null
  endDate?: string | number[] | null
}

export interface CashHolding {
  cashierId: FineractId
  businessDate: string
  currencyCode: string
  openingFunds: number | string
  inflows: number | string
  outflows: number | string
  settlementsAndDeposits: number | string
  currentBalance: number | string
}

export interface CashierClosingContext {
  cashierId: FineractId
  businessDate: string
  currencyCode: string
  status: string
  registerStatus?: string | null
  closingId?: FineractId | null
}

export interface CashierClosingReceipt {
  id: FineractId
  cashierId: FineractId
  businessDate: string
  currencyCode: string
  difference?: number | string | null
  differenceType?: string | null
  authorizedOn?: string | null
}

export interface TransactionHistoryItem {
  historyId: string
  transactionDate: string
  operation: string
  inflow?: number | string | null
  outflow?: number | string | null
  currencyCode?: string | null
  decimalPlaces: number | null
  concept: string
  status: string
  reference: string
  tellerId?: FineractId | null
  clientId?: FineractId | null
}

export interface TransactionHistorySearch {
  items: TransactionHistoryItem[]
  totalFilteredRecords: number
  offset: number
  limit: number
}

export interface WorkspaceIdentity {
  tenant: string
  userId: number | null
  officeId: number | null
  staffId: number | null
  businessDate: string
  key: string
}

export interface TellerAssignment {
  cashierId: FineractId
  tellerId: FineractId
  tellerName: string
  cashierName: string
  officeName: string | null
}

export type AssignmentResolution =
  | { kind: 'resolved'; assignments: TellerAssignment[] }
  | { kind: 'none'; reason: 'no-staff' | 'no-assignment' }
  | { kind: 'error'; reason: 'forbidden' | 'unavailable' }

export type SessionResolution =
  | { kind: 'loading' }
  | AssignmentResolution
  | { kind: 'selection-required'; assignments: TellerAssignment[] }

export type Section<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'forbidden' }
  | { status: 'error' }

export const LOADING: Section<never> = { status: 'loading' }

export interface CurrencyRegister {
  currencyCode: string
  state: RegisterState
  closingId: FineractId | null
}

export interface ClosingOutcome {
  currencyCode: string
  difference: number | string | null
  differenceType: string | null
  authorizedOn: string | null
}

export interface RegisterSnapshot {
  registers: CurrencyRegister[]
  outcomes: ClosingOutcome[]
}
