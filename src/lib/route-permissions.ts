/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { matchPath } from 'react-router-dom'

/**
 * The Fineract permission each action page needs, keyed by the last segment
 * of its URL. The action menus read the same tables, so a menu item and the
 * page it opens can never ask for different permissions.
 *
 * Every code here is one Fineract defines (GET /permissions); a code it does
 * not define would hide the action from everyone but a super user.
 */
export const LOAN_ACTION_PERMISSIONS = {
  AddCollateral: 'CREATE_COLLATERAL',
  AddInterestPause: 'CREATE_INTEREST_PAUSE',
  AddLoanCharge: 'CREATE_LOANCHARGE',
  Approve: 'APPROVE_LOAN',
  AssignLoanOfficer: 'UPDATELOANOFFICER_LOAN',
  AttachLoanOriginator: 'ATTACH_LOAN_ORIGINATOR',
  'Charge-Off': 'CHARGEOFF_LOAN',
  Close: 'CLOSE_LOAN',
  'Close-as-Rescheduled': 'CLOSEASRESCHEDULED_LOAN',
  ContractTermination: 'CONTRACT_TERMINATION_LOAN',
  CreateGuarantor: 'CREATE_GUARANTOR',
  CreditBalanceRefund: 'CREDITBALANCEREFUND_LOAN',
  Delete: 'DELETE_LOAN',
  Disburse: 'DISBURSE_LOAN',
  EditRepaymentSchedule: 'ADJUST_REPAYMENT_SCHEDULE',
  DisbursetoSavings: 'DISBURSETOSAVINGS_LOAN',
  Foreclosure: 'FORECLOSURE_LOAN',
  GoodwillCredit: 'GOODWILLCREDIT_LOAN',
  InterestPaymentWaiver: 'INTERESTPAYMENTWAIVER_LOAN',
  LoanScreenReports: 'READ_LOAN',
  MakeRepayment: 'REPAYMENT_LOAN',
  MerchantIssuedRefund: 'MERCHANTISSUEDREFUND_LOAN',
  Modify: 'UPDATE_LOAN',
  PayoutRefund: 'PAYOUTREFUND_LOAN',
  // A prepayment is posted as a repayment.
  PrepayLoan: 'REPAYMENT_LOAN',
  'Re-Age': 'REAGE_LOAN',
  'Re-Amortize': 'REAMORTIZE_LOAN',
  RecoverFromGuarantor: 'RECOVERGUARANTEES_LOAN',
  RecoveryPayment: 'RECOVERYPAYMENT_LOAN',
  Reject: 'REJECT_LOAN',
  Reschedule: 'CREATE_RESCHEDULELOAN',
  SellLoan: 'SALE_LOAN',
  UndoApproval: 'APPROVALUNDO_LOAN',
  UndoDisbursal: 'DISBURSALUNDO_LOAN',
  UndoWriteOff: 'UNDOWRITEOFF_LOAN',
  ViewGuarantors: 'READ_GUARANTOR',
  WaiveInterest: 'WAIVEINTERESTPORTION_LOAN',
  WithdrawnByClient: 'WITHDRAW_LOAN',
  WriteOff: 'WRITEOFF_LOAN',
} as const

export const SAVINGS_ACTION_PERMISSIONS = {
  Activate: 'ACTIVATE_SAVINGSACCOUNT',
  AddCharge: 'CREATE_SAVINGSACCOUNTCHARGE',
  Approve: 'APPROVE_SAVINGSACCOUNT',
  AssignStaff: 'UPDATESAVINGSOFFICER_SAVINGSACCOUNT',
  Deposit: 'DEPOSIT_SAVINGSACCOUNT',
  HoldAmount: 'HOLDAMOUNT_SAVINGSACCOUNT',
  Reject: 'REJECT_SAVINGSACCOUNT',
  UndoApproval: 'APPROVALUNDO_SAVINGSACCOUNT',
  Withdrawal: 'WITHDRAWAL_SAVINGSACCOUNT',
} as const

export const SHARES_ACTION_PERMISSIONS = {
  Activate: 'ACTIVATE_SHAREACCOUNT',
  ApplyAdditionalShares: 'APPLYADDITIONALSHARES_SHAREACCOUNT',
  Approve: 'APPROVE_SHAREACCOUNT',
  Close: 'CLOSE_SHAREACCOUNT',
  RedeemShares: 'REDEEMSHARES_SHAREACCOUNT',
  Reject: 'REJECT_SHAREACCOUNT',
  UndoApproval: 'UNDOAPPROVAL_SHAREACCOUNT',
} as const

export const CLIENT_ACTION_PERMISSIONS = {
  activate: 'ACTIVATE_CLIENT',
  'add-charge': 'CREATE_CLIENTCHARGE',
  'assign-staff': 'ASSIGNSTAFF_CLIENT',
  close: 'CLOSE_CLIENT',
  reject: 'REJECT_CLIENT',
  'transfer-client': 'PROPOSETRANSFER_CLIENT',
  'unassign-staff': 'UNASSIGNSTAFF_CLIENT',
  withdraw: 'WITHDRAW_CLIENT',
} as const

export const GROUP_ACTION_PERMISSIONS = {
  activate: 'ACTIVATE_GROUP',
  'assign-staff': 'ASSIGNSTAFF_GROUP',
  'attach-meeting': 'CREATE_MEETING',
  attendance: 'SAVEORUPDATEATTENDANCE_MEETING',
  close: 'CLOSE_GROUP',
  'manage-members': 'ASSOCIATECLIENTS_GROUP',
  'transfer-clients': 'TRANSFERCLIENTS_GROUP',
  'unassign-staff': 'UNASSIGNSTAFF_GROUP',
} as const

export const CENTER_ACTION_PERMISSIONS = {
  activate: 'ACTIVATE_CENTER',
  // Fineract assigns a center's staff with the group command.
  'assign-staff': 'ASSIGNSTAFF_GROUP',
  'attach-meeting': 'CREATE_MEETING',
  close: 'CLOSE_CENTER',
} as const

interface RouteRule {
  pattern: string
  permission: string
}

const actionRules = (
  base: string,
  actions: Record<string, string>
): RouteRule[] =>
  Object.entries(actions).map(([action, permission]) => ({
    pattern: `${base}/actions/${action}`,
    permission,
  }))

/** The account pages hang off both a client and a group. */
const OWNERS = ['/clients/:ownerId', '/groups/:ownerId']

/**
 * Fineract's GET /permissions does not define READ_CONFIG_WIZARD; matching
 * Angular's toolbar guard, ALL_FUNCTIONS and ALL_FUNCTIONS_READ satisfy it.
 */
export const CONFIG_WIZARD_PERMISSION = 'READ_CONFIG_WIZARD'

const ROUTE_RULES: RouteRule[] = [
  { pattern: '/configuration-wizard', permission: CONFIG_WIZARD_PERMISSION },
  {
    pattern: '/configuration-wizard/offices',
    permission: CONFIG_WIZARD_PERMISSION,
  },
  {
    pattern: '/configuration-wizard/currencies',
    permission: CONFIG_WIZARD_PERMISSION,
  },
  {
    pattern: '/configuration-wizard/holidays',
    permission: CONFIG_WIZARD_PERMISSION,
  },
  {
    pattern: '/configuration-wizard/employees',
    permission: CONFIG_WIZARD_PERMISSION,
  },
  {
    pattern: '/configuration-wizard/working-days',
    permission: CONFIG_WIZARD_PERMISSION,
  },
  {
    pattern: '/configuration-wizard/summary',
    permission: CONFIG_WIZARD_PERMISSION,
  },

  { pattern: '/clients/create', permission: 'CREATE_CLIENT' },
  { pattern: '/clients/:id/edit', permission: 'UPDATE_CLIENT' },
  ...actionRules('/clients/:id', CLIENT_ACTION_PERMISSIONS),
  {
    pattern: '/clients/:id/shares-accounts/create',
    permission: 'CREATE_SHAREACCOUNT',
  },
  {
    pattern: '/clients/:id/fixed-deposits-accounts/create',
    permission: 'CREATE_FIXEDDEPOSITACCOUNT',
  },
  {
    pattern: '/clients/:id/recurring-deposits-accounts/create',
    permission: 'CREATE_RECURRINGDEPOSITACCOUNT',
  },

  { pattern: '/groups/create', permission: 'CREATE_GROUP' },
  { pattern: '/groups/:id/edit', permission: 'UPDATE_GROUP' },
  ...actionRules('/groups/:id', GROUP_ACTION_PERMISSIONS),

  { pattern: '/centers/create', permission: 'CREATE_CENTER' },
  { pattern: '/centers/:id/edit', permission: 'UPDATE_CENTER' },
  ...actionRules('/centers/:id', CENTER_ACTION_PERMISSIONS),

  ...OWNERS.flatMap(owner => [
    {
      pattern: `${owner}/savings-accounts/create`,
      permission: 'CREATE_SAVINGSACCOUNT',
    },
    ...actionRules(`${owner}/loans-accounts/:loanId`, LOAN_ACTION_PERMISSIONS),
    ...actionRules(
      `${owner}/savings-accounts/:savingsId`,
      SAVINGS_ACTION_PERMISSIONS
    ),
    ...actionRules(
      `${owner}/shares-accounts/:sharesId`,
      SHARES_ACTION_PERMISSIONS
    ),
  ]),

  {
    pattern: '/products/breach-configurations/create',
    permission: 'CREATE_WORKINGCAPITALBREACH',
  },
  {
    pattern: '/products/breach-configurations/:id/edit',
    permission: 'UPDATE_WORKINGCAPITALBREACH',
  },
]

/**
 * The path as the router compares it: each segment decoded, so an encoded
 * spelling of a URL (/clients/cre%61te) needs what the plain one does.
 */
const decodePathname = (pathname: string): string => {
  try {
    return pathname
      .split('/')
      .map(segment => decodeURIComponent(segment).replace(/\//g, '%2F'))
      .join('/')
  } catch {
    // Malformed encoding, which the router leaves undecoded too
    return pathname
  }
}

/**
 * The permission the page at `pathname` needs, or undefined when it needs no
 * more than a signed-in session. Matched case-insensitively, as the router
 * matches these paths.
 */
export const routePermission = (pathname: string): string | undefined => {
  const decoded = decodePathname(pathname)
  return ROUTE_RULES.find(rule =>
    matchPath({ path: rule.pattern, end: true }, decoded)
  )?.permission
}
