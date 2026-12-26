/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * Layer 2 — Route registry.
 *
 * React uses history-based routing (`/login`, `/clients`).
 * Angular uses hash-based routing (`/#/login`, `/#/clients`).
 *
 * Specs never hard-code routes — they consume this registry through
 * page object `navigate()` calls. The `AppRoutes` interface mirrors
 * the Angular counterpart at
 * `openMF/web-app:playwright/config/routes.ts`
 * so a portability swap is config-only.
 */

export interface AppRoutes {
  login: string
  home: string
  clients: string
  clientCreate: string
  clientView: (id: number) => string
  clientAction: (id: number, action: string) => string
  savingsAccountView: (clientId: number, savingsId: number) => string
  savingsAccountAction: (
    clientId: number,
    savingsId: number,
    action: string
  ) => string
  loanAccountView: (clientId: number, loanId: number) => string
  loanAccountAction: (
    clientId: number,
    loanId: number,
    action: string
  ) => string
  groups: string
  groupCreate: string
  groupView: (id: number) => string
  users: string
  userCreate: string
  userView: (id: number) => string
  /** Manage offices. */
  offices: string
  officeCreate: string
  /** Manage employees. */
  employees: string
  employeeCreate: string
  /** Loan products list. */
  loanProducts: string
  /** Create loan product, the step-by-step form. */
  loanProductCreate: string
  /** Savings products list. */
  savingsProducts: string
  savingsProductCreate: string
  chartOfAccounts: string
  glAccountCreate: string
  /**
   * Journal entries of one transaction. `transactionId` is the ledger
   * id: `L<id>` for a loan transaction, `S<id>` for a savings one.
   */
  journalEntryTransaction: (transactionId: string) => string
  /** Create savings account, the step-by-step form of a client. */
  savingsAccountCreate: (clientId: number) => string
  /** The Personal Data tab of the client page. */
  clientPersonalData: (id: number) => string
  /** Family members tab of a client. */
  clientFamilyMembers: (id: number) => string
  /** Add family member form. It is a page, not a dialog. */
  clientFamilyMemberAdd: (id: number) => string
  /** Identities tab of a client. */
  clientIdentities: (id: number) => string
  /** Notes tab of a client. */
  clientNotes: (id: number) => string
  /** One charge of a client. */
  clientChargeView: (id: number, chargeId: number) => string
  /**
   * A group action form. `action` is the label of the action in the
   * group menu, e.g. "Manage Members".
   */
  groupAction: (id: number, action: string) => string
  /** System > Audit Trails. */
  auditTrails: string
  /** System > Audit Trails > one entry. */
  auditTrailEntry: (id: number) => string
  /** The loans list. */
  loans: string
  /**
   * The Loan Documents tab of a loan account. The loan account view is
   * routed only under a group.
   */
  groupLoanDocuments: (groupId: number, loanId: number) => string
  /** The Address tab of the client page. */
  clientAddress: (id: number) => string
  /** Checker Inbox and Tasks, the Checker Inbox tab. */
  checkerInbox: string
  /** Checker Inbox and Tasks, the Client Approval tab. */
  clientApproval: string
  /** Checker Inbox and Tasks, the Loan Approval tab. */
  loanApproval: string
  /**
   * Where the Pay button of a client charge leads. No page is routed
   * there yet.
   */
  clientChargePay: (id: number, chargeId: number) => string
}

export const ROUTES: AppRoutes = {
  login: '/login',
  home: '/home',
  clients: '/clients',
  clientCreate: '/clients/create',
  clientView: id => `/clients/${id}/general`,
  // The specs name an action as its menu label ("Activate", "Transfer
  // Client"). The client action routes are that label in kebab-case.
  clientAction: (id, action) =>
    `/clients/${id}/actions/${action.trim().toLowerCase().replace(/\s+/g, '-')}`,
  savingsAccountView: (clientId, savingsId) =>
    `/clients/${clientId}/savings-accounts/${savingsId}/general`,
  // The route segment is the action name without spaces: "Undo Approval"
  // is routed as /actions/UndoApproval.
  savingsAccountAction: (clientId, savingsId, action) =>
    `/clients/${clientId}/savings-accounts/${savingsId}/actions/${encodeURIComponent(action.replace(/\s+/g, ''))}`,
  // A client's loan account has no view page in this app yet (only
  // /groups/:id/loans-accounts/:loanId is routed). The client page lists
  // the loan, so that is where the loan "view" lives for now. See
  // `pages/loans/loan-account-view.page.ts`.
  loanAccountView: clientId => `/clients/${clientId}/general`,
  // The loan action routes are the menu label without spaces
  // ("Undo Approval" -> "UndoApproval").
  loanAccountAction: (clientId, loanId, action) =>
    `/clients/${clientId}/loans-accounts/${loanId}/actions/${action.replace(/\s+/g, '')}`,
  groups: '/groups',
  groupCreate: '/groups/create',
  // The group page on its General tab, the tab web-app opens a group on.
  groupView: id => `/groups/${id}/general`,
  users: '/appusers',
  userCreate: '/appusers/create',
  userView: id => `/appusers/${id}`,
  offices: '/organization/offices',
  officeCreate: '/organization/offices/create',
  employees: '/organization/employees',
  employeeCreate: '/organization/employees/create',
  loanProducts: '/products/loan-products',
  // `/create` alone is a page that offers product templates.
  loanProductCreate: '/products/loan-products/create/classic',
  savingsProducts: '/products/saving-products',
  savingsProductCreate: '/products/saving-products/create',
  chartOfAccounts: '/accounting/chart-of-accounts',
  glAccountCreate: '/accounting/chart-of-accounts/gl-accounts/create',
  journalEntryTransaction: transactionId =>
    `/accounting/journal-entries/transactions/view/${transactionId}`,
  savingsAccountCreate: clientId =>
    `/clients/${clientId}/savings-accounts/create`,
  clientPersonalData: id => `/clients/${id}/personal-data`,
  clientFamilyMembers: id => `/clients/${id}/family-members`,
  clientFamilyMemberAdd: id => `/clients/${id}/family-members/add`,
  clientIdentities: id => `/clients/${id}/identities`,
  clientNotes: id => `/clients/${id}/notes`,
  clientChargeView: (id, chargeId) => `/clients/${id}/charges/${chargeId}`,
  // The group action routes are the menu label in kebab-case
  // ("Manage Members" -> "manage-members").
  groupAction: (id, action) =>
    `/groups/${id}/actions/${action.trim().toLowerCase().replace(/\s+/g, '-')}`,
  auditTrails: '/system/audit-trails',
  auditTrailEntry: id => `/system/audit-trails/${id}`,
  loans: '/loans',
  groupLoanDocuments: (groupId, loanId) =>
    `/groups/${groupId}/loans-accounts/${loanId}/loan-documents`,
  clientAddress: id => `/clients/${id}/address`,
  checkerInbox: '/checker-inbox-and-tasks/checker-inbox',
  clientApproval: '/checker-inbox-and-tasks/client-approval',
  loanApproval: '/checker-inbox-and-tasks/loan-approval',
  clientChargePay: (id, chargeId) => `/clients/${id}/charges/${chargeId}/pay`,
}

/**
 * The app route of `url`, without the query string. This app uses
 * history routing, so that is the pathname. Same helper as in
 * `openMF/web-app:playwright/config/routes.ts`, where it reads the hash.
 */
export function appRoutePath(url: URL): string {
  return url.pathname
}
