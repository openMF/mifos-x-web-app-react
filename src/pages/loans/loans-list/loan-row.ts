/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/** Loan status ids Fineract reports for rejected, withdrawn and closed loans */
const STATUS_WITHDRAWN = 400
const STATUS_REJECTED = 500
const CLOSED_STATUS_IDS = [600, 601, 602]

export type Severity = 'active' | 'arrears' | 'pending' | 'closed' | 'neutral'

/** A date as Fineract sends it: [year, month, day] */
export type FineractDate = number[]

export interface LoanCurrency {
  code?: string
  decimalPlaces?: number
}

/**
 * Shape the loans list endpoint returns at runtime. The generated type
 * declares pageItems as a Set of the single-loan response, which carries
 * neither the client's office nor the loan type.
 */
export interface LoansListItem {
  id?: number
  accountNo?: string
  externalId?: string | { value?: string } | null
  clientId?: number
  clientName?: string
  clientOfficeId?: number
  group?: { id?: number; name?: string; officeId?: number }
  loanProductId?: number
  loanProductName?: string
  loanOfficerName?: string
  loanType?: { value?: string }
  principal?: number
  annualInterestRate?: number
  interestRatePerPeriod?: number
  numberOfRepayments?: number
  currency?: LoanCurrency
  inArrears?: boolean
  status?: {
    id?: number
    code?: string
    value?: string
    active?: boolean
    closed?: boolean
    overpaid?: boolean
    pendingApproval?: boolean
    waitingForDisbursal?: boolean
  }
  timeline?: {
    submittedOnDate?: FineractDate
    expectedDisbursementDate?: FineractDate
    actualDisbursementDate?: FineractDate
    expectedMaturityDate?: FineractDate
    actualMaturityDate?: FineractDate
    closedOnDate?: FineractDate
  }
  summary?: {
    principalOutstanding?: number
    totalOutstanding?: number
    totalOverdue?: number
  }
}

export type LoanStatusKey =
  | 'list.statuses.invalid'
  | 'list.statuses.submittedAndPendingApproval'
  | 'list.statuses.approved'
  | 'list.statuses.active'
  | 'list.statuses.transferInProgress'
  | 'list.statuses.transferOnHold'
  | 'list.statuses.withdrawnByApplicant'
  | 'list.statuses.rejected'
  | 'list.statuses.closedObligationsMet'
  | 'list.statuses.closedWrittenOff'
  | 'list.statuses.closedRescheduled'
  | 'list.statuses.overpaid'

const STATUS_KEY_BY_CODE: Record<string, LoanStatusKey> = {
  'loanStatusType.invalid': 'list.statuses.invalid',
  'loanStatusType.submitted.and.pending.approval':
    'list.statuses.submittedAndPendingApproval',
  'loanStatusType.approved': 'list.statuses.approved',
  'loanStatusType.active': 'list.statuses.active',
  'loanStatusType.transfer.in.progress': 'list.statuses.transferInProgress',
  'loanStatusType.transfer.on.hold': 'list.statuses.transferOnHold',
  'loanStatusType.withdrawn.by.client': 'list.statuses.withdrawnByApplicant',
  'loanStatusType.rejected': 'list.statuses.rejected',
  'loanStatusType.closed.obligations.met': 'list.statuses.closedObligationsMet',
  'loanStatusType.closed.written.off': 'list.statuses.closedWrittenOff',
  'loanStatusType.closed.reschedule.outstanding.amount':
    'list.statuses.closedRescheduled',
  'loanStatusType.overpaid': 'list.statuses.overpaid',
}

const STATUS_KEY_BY_ID: Record<number, LoanStatusKey> = {
  0: 'list.statuses.invalid',
  100: 'list.statuses.submittedAndPendingApproval',
  200: 'list.statuses.approved',
  300: 'list.statuses.active',
  303: 'list.statuses.transferInProgress',
  304: 'list.statuses.transferOnHold',
  400: 'list.statuses.withdrawnByApplicant',
  500: 'list.statuses.rejected',
  600: 'list.statuses.closedObligationsMet',
  601: 'list.statuses.closedWrittenOff',
  602: 'list.statuses.closedRescheduled',
  700: 'list.statuses.overpaid',
}

const STATUS_KEY_BY_VALUE: Record<string, LoanStatusKey> = {
  invalid: 'list.statuses.invalid',
  'submitted and pending approval': 'list.statuses.submittedAndPendingApproval',
  approved: 'list.statuses.approved',
  active: 'list.statuses.active',
  'transfer in progress': 'list.statuses.transferInProgress',
  'transfer on hold': 'list.statuses.transferOnHold',
  'withdrawn by applicant': 'list.statuses.withdrawnByApplicant',
  rejected: 'list.statuses.rejected',
  'closed (obligations met)': 'list.statuses.closedObligationsMet',
  'closed (written off)': 'list.statuses.closedWrittenOff',
  'closed (rescheduled)': 'list.statuses.closedRescheduled',
  overpaid: 'list.statuses.overpaid',
}

/** Resolves the translation key for a Fineract loan status */
export const loanStatusKey = (
  status?: LoansListItem['status']
): LoanStatusKey | undefined => {
  if (!status) return undefined
  if (status.code && STATUS_KEY_BY_CODE[status.code]) {
    return STATUS_KEY_BY_CODE[status.code]
  }
  if (status.id !== undefined && STATUS_KEY_BY_ID[status.id]) {
    return STATUS_KEY_BY_ID[status.id]
  }
  const value = status.value?.trim().toLowerCase()
  return value ? STATUS_KEY_BY_VALUE[value] : undefined
}

/** Row shape the table renders */
export interface LoanRow {
  id: number
  accountNo: string
  borrowerName: string
  loanType: string
  clientId?: number
  groupId?: number
  officeId?: number
  productId?: number
  productName: string
  principal?: number
  currency?: LoanCurrency
  statusValue: string
  severity: Severity
  isClosed: boolean
  /** The loan as the endpoint returned it, which the optional columns read */
  source: LoansListItem
}

/** Groups Fineract's loan states into the colours the list distinguishes */
const severityOf = (loan: LoansListItem): Severity => {
  const s = loan.status ?? {}
  // overpaid is its own state, not one waiting on approval or disbursal
  if (s.overpaid) return 'neutral'
  // an active loan that is overdue needs attention rather than looking healthy
  if (s.active) return loan.inArrears ? 'arrears' : 'active'
  if (s.pendingApproval || s.waitingForDisbursal) return 'pending'
  if (
    s.closed ||
    s.id === STATUS_WITHDRAWN ||
    s.id === STATUS_REJECTED ||
    CLOSED_STATUS_IDS.includes(s.id ?? -1)
  ) {
    return 'closed'
  }
  return 'neutral'
}

export const toRow = (loan: LoansListItem): LoanRow => {
  const severity = severityOf(loan)
  return {
    id: loan.id ?? 0,
    accountNo: loan.accountNo ?? '',
    borrowerName: (loan.clientName || loan.group?.name || '').trim(),
    loanType: loan.loanType?.value ?? '',
    clientId: loan.clientId,
    groupId: loan.group?.id,
    // client loans carry the office at the top level, group loans only nested
    officeId: loan.clientOfficeId ?? loan.group?.officeId,
    productId: loan.loanProductId,
    productName: loan.loanProductName ?? '',
    principal: loan.principal,
    currency: loan.currency,
    statusValue: loan.status?.value ?? '',
    severity,
    isClosed: severity === 'closed',
    source: loan,
  }
}
