/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { hasPermission } from '@/lib/permissions'
import { hasAllPermissions, hasStrictPermission } from './baseTellerPermissions'
import type {
  BaseTellerCategory,
  BaseTellerWorkflow,
  FrequentOperationSlot,
  FrequentShortcut,
  RegisterState,
  WorkflowAvailability,
} from './types'

export const BASE_TELLER_CATEGORIES: readonly {
  id: BaseTellerCategory
  titleKey: string
  descriptionKey: string
}[] = [
  {
    id: 'customer',
    titleKey: 'baseTeller.categories.customer.title',
    descriptionKey: 'baseTeller.categories.customer.description',
  },
  {
    id: 'cash-drawer',
    titleKey: 'baseTeller.categories.cashDrawer.title',
    descriptionKey: 'baseTeller.categories.cashDrawer.description',
  },
  {
    id: 'vault-banks',
    titleKey: 'baseTeller.categories.vaultBanks.title',
    descriptionKey: 'baseTeller.categories.vaultBanks.description',
  },
  {
    id: 'consultations',
    titleKey: 'baseTeller.categories.consultations.title',
    descriptionKey: 'baseTeller.categories.consultations.description',
  },
  {
    id: 'closings',
    titleKey: 'baseTeller.categories.closings.title',
    descriptionKey: 'baseTeller.categories.closings.description',
  },
]

const tellerRoute = (...segments: string[]) =>
  ['/organization/base-teller', ...segments].join('/')

/**
 * Single navigation and permission registry for Base Teller operations.
 *
 * Mirrors Angular `BASE_TELLER_WORKFLOWS`:
 * - WEB-1511 replaced the retired manual Catalog Updates screen (WEB-1567)
 *   with Denomination Catalog.
 * - Cash Allocations (cash drawer opening / provisioning) is tracked by
 *   MXWAR-147 and excluded from active actions in MXWAR-306.
 * - Individual sub-pages start with `implemented: false` so no card links
 *   to a 404 route until its migration PR lands.
 */
export const BASE_TELLER_WORKFLOWS: readonly BaseTellerWorkflow[] = [
  {
    id: 'multiDeposit',
    labelKey: 'baseTeller.operations.multiDeposit.title',
    descriptionKey: 'baseTeller.operations.multiDeposit.description',
    termsKey: 'baseTeller.operations.multiDeposit.terms',
    iconName: 'payments',
    permission: 'READ_BASE_TELLER_DEPOSIT_SESSION',
    route: tellerRoute('deposits'),
    category: 'customer',
    authorize: granted =>
      hasAllPermissions(granted, [
        'READ_BASE_TELLER_DEPOSIT_SESSION',
        'READ_CLIENT',
        'READ_SAVINGSACCOUNT',
      ]),
    implemented: false,
  },
  {
    id: 'savingsDeposit',
    labelKey: 'baseTeller.operations.savingsDeposit.title',
    descriptionKey: 'baseTeller.operations.savingsDeposit.description',
    termsKey: 'baseTeller.operations.savingsDeposit.terms',
    iconName: 'download',
    permission: 'DEPOSIT_SAVINGSACCOUNT',
    route: tellerRoute('savings-account-deposits'),
    category: 'customer',
    implemented: false,
  },
  {
    id: 'withdrawal',
    labelKey: 'baseTeller.operations.withdrawal.title',
    descriptionKey: 'baseTeller.operations.withdrawal.description',
    termsKey: 'baseTeller.operations.withdrawal.terms',
    iconName: 'upload',
    permission: 'READ_BASE_TELLER_WITHDRAWAL',
    route: tellerRoute('withdrawals'),
    category: 'customer',
    authorize: granted =>
      hasAllPermissions(granted, [
        'READ_BASE_TELLER_WITHDRAWAL',
        'READ_CLIENT',
        'READ_SAVINGSACCOUNT',
      ]),
    emphasis: 'danger',
    implemented: false,
  },
  {
    id: 'loanPayment',
    labelKey: 'baseTeller.operations.loanPayment.title',
    descriptionKey: 'baseTeller.operations.loanPayment.description',
    termsKey: 'baseTeller.operations.loanPayment.terms',
    iconName: 'creditCard',
    permission: 'READ_BASE_TELLER_CREDIT_PAYMENT',
    route: tellerRoute('credit-payments'),
    category: 'customer',
    implemented: false,
  },
  {
    id: 'servicePayment',
    labelKey: 'baseTeller.operations.servicePayment.title',
    descriptionKey: 'baseTeller.operations.servicePayment.description',
    termsKey: 'baseTeller.operations.servicePayment.terms',
    iconName: 'receipt',
    permission: 'READ_BASE_TELLER_SERVICE_PAYMENT',
    route: tellerRoute('service-payments'),
    category: 'customer',
    implemented: false,
  },
  {
    id: 'savingsOpening',
    labelKey: 'baseTeller.operations.savingsOpening.title',
    descriptionKey: 'baseTeller.operations.savingsOpening.description',
    termsKey: 'baseTeller.operations.savingsOpening.terms',
    iconName: 'piggyBank',
    permission: 'READ_TELLER',
    route: tellerRoute('savings-account-openings'),
    category: 'customer',
    implemented: false,
  },
  {
    id: 'accountTransfers',
    labelKey: 'baseTeller.operations.accountTransfers.title',
    descriptionKey: 'baseTeller.operations.accountTransfers.description',
    termsKey: 'baseTeller.operations.accountTransfers.terms',
    iconName: 'arrowLeftRight',
    permission: 'READ_ACCOUNTTRANSFER',
    route: tellerRoute('account-transfers'),
    category: 'customer',
    authorize: granted => hasAllPermissions(granted, ['READ_ACCOUNTTRANSFER']),
    implemented: false,
  },
  {
    id: 'returnedCheck',
    labelKey: 'baseTeller.operations.returnedCheck.title',
    descriptionKey: 'baseTeller.operations.returnedCheck.description',
    termsKey: 'baseTeller.operations.returnedCheck.terms',
    iconName: 'fileWarning',
    permission: 'READ_BASE_TELLER_RETURNED_CHECK_PAYMENT',
    route: tellerRoute('returned-check-payments'),
    category: 'customer',
    implemented: false,
  },
  {
    id: 'foreignCurrency',
    labelKey: 'baseTeller.operations.foreignCurrency.title',
    descriptionKey: 'baseTeller.operations.foreignCurrency.description',
    termsKey: 'baseTeller.operations.foreignCurrency.terms',
    iconName: 'currencyExchange',
    permission: 'READ_BASE_TELLER_FX',
    route: tellerRoute('foreign-currency'),
    category: 'customer',
    authorize: granted => hasStrictPermission(granted, 'READ_BASE_TELLER_FX'),
    implemented: false,
  },
  {
    id: 'cashExchange',
    labelKey: 'baseTeller.operations.cashExchange.title',
    descriptionKey: 'baseTeller.operations.cashExchange.description',
    termsKey: 'baseTeller.operations.cashExchange.terms',
    iconName: 'repeat',
    permission: 'READ_BASE_TELLER_CASH_EXCHANGE',
    route: tellerRoute('cash-exchange'),
    category: 'customer',
    implemented: false,
  },
  {
    id: 'cashAllocation',
    labelKey: 'baseTeller.operations.cashAllocation.title',
    descriptionKey: 'baseTeller.operations.cashAllocation.description',
    termsKey: 'baseTeller.operations.cashAllocation.terms',
    iconName: 'plusCircle',
    permission: 'READ_BASE_TELLER_CASH_ALLOCATION',
    route: tellerRoute('cash-allocations'),
    category: 'cash-drawer',
    implemented: false,
    trackedBy: 'MXWAR-147',
  },
  {
    id: 'cashPickup',
    labelKey: 'baseTeller.operations.cashPickup.title',
    descriptionKey: 'baseTeller.operations.cashPickup.description',
    termsKey: 'baseTeller.operations.cashPickup.terms',
    iconName: 'moveUp',
    permission: 'READ_BASE_TELLER_CASH_DRAWER_PICKUP',
    route: tellerRoute('cash-drawer-pickup'),
    category: 'cash-drawer',
    implemented: false,
  },
  {
    id: 'cashOnHand',
    labelKey: 'baseTeller.operations.cashOnHand.title',
    descriptionKey: 'baseTeller.operations.cashOnHand.description',
    termsKey: 'baseTeller.operations.cashOnHand.terms',
    iconName: 'wallet',
    permission: 'READ_CASH_HOLDINGS',
    route: tellerRoute('cash-on-hand'),
    category: 'cash-drawer',
    implemented: false,
  },
  {
    id: 'cashTransfers',
    labelKey: 'baseTeller.operations.cashTransfers.title',
    descriptionKey: 'baseTeller.operations.cashTransfers.description',
    termsKey: 'baseTeller.operations.cashTransfers.terms',
    iconName: 'arrowRightLeft',
    permission: 'READ_BASE_TELLER_CASH_TRANSFER',
    route: tellerRoute('cash-transfers-between-tellers'),
    category: 'cash-drawer',
    authorize: granted =>
      hasAllPermissions(granted, ['READ_BASE_TELLER_CASH_TRANSFER']),
    implemented: false,
  },
  {
    id: 'cashInventory',
    labelKey: 'baseTeller.operations.cashInventory.title',
    descriptionKey: 'baseTeller.operations.cashInventory.description',
    termsKey: 'baseTeller.operations.cashInventory.terms',
    iconName: 'barChart',
    permission: 'READ_BASE_TELLER_CASH_INVENTORY',
    route: tellerRoute('cash-inventory'),
    category: 'cash-drawer',
    implemented: false,
  },
  {
    id: 'globalCashCount',
    labelKey: 'baseTeller.operations.globalCashCount.title',
    descriptionKey: 'baseTeller.operations.globalCashCount.description',
    termsKey: 'baseTeller.operations.globalCashCount.terms',
    iconName: 'clipboardCheck',
    permission: 'READ_GLOBAL_SETTLEMENT',
    route: tellerRoute('global-cash-count'),
    category: 'cash-drawer',
    implemented: false,
  },
  {
    id: 'vaultDeposit',
    labelKey: 'baseTeller.operations.vaultDeposit.title',
    descriptionKey: 'baseTeller.operations.vaultDeposit.description',
    termsKey: 'baseTeller.operations.vaultDeposit.terms',
    iconName: 'shield',
    permission: 'READ_BASE_TELLER_CASH_INVENTORY',
    route: tellerRoute('vault-cash-deposit'),
    category: 'vault-banks',
    authorize: granted =>
      hasAllPermissions(granted, ['READ_BASE_TELLER_CASH_INVENTORY']),
    implemented: false,
  },
  {
    id: 'vaultHistory',
    labelKey: 'baseTeller.operations.vaultHistory.title',
    descriptionKey: 'baseTeller.operations.vaultHistory.description',
    termsKey: 'baseTeller.operations.vaultHistory.terms',
    iconName: 'history',
    permission: 'READ_BASE_TELLER_TRANSACTION_HISTORY',
    route: tellerRoute('vault-cash-deposit', 'history'),
    category: 'vault-banks',
    authorize: granted =>
      hasAllPermissions(granted, ['READ_BASE_TELLER_TRANSACTION_HISTORY']),
    implemented: false,
  },
  {
    id: 'bankDeposit',
    labelKey: 'baseTeller.operations.bankDeposit.title',
    descriptionKey: 'baseTeller.operations.bankDeposit.description',
    termsKey: 'baseTeller.operations.bankDeposit.terms',
    iconName: 'landmark',
    permission: 'CREATE_CASH_DEPOSIT',
    route: tellerRoute('bank-deposit'),
    category: 'vault-banks',
    implemented: false,
  },
  {
    id: 'depositInTransit',
    labelKey: 'baseTeller.operations.depositInTransit.title',
    descriptionKey: 'baseTeller.operations.depositInTransit.description',
    termsKey: 'baseTeller.operations.depositInTransit.terms',
    iconName: 'truck',
    permission: 'CREATE_CASH_DEPOSIT',
    route: tellerRoute('deposit-in-transit'),
    category: 'vault-banks',
    implemented: false,
  },
  {
    id: 'cashOperationHistory',
    labelKey: 'baseTeller.operations.cashOperationHistory.title',
    descriptionKey: 'baseTeller.operations.cashOperationHistory.description',
    termsKey: 'baseTeller.operations.cashOperationHistory.terms',
    iconName: 'history',
    permission: 'READ_CASH_OPERATION_HISTORY',
    route: tellerRoute('cash-operation-history'),
    category: 'vault-banks',
    implemented: false,
  },
  {
    id: 'transactionHistory',
    labelKey: 'baseTeller.operations.transactionHistory.title',
    descriptionKey: 'baseTeller.operations.transactionHistory.description',
    termsKey: 'baseTeller.operations.transactionHistory.terms',
    iconName: 'scrollText',
    permission: 'READ_BASE_TELLER_TRANSACTION_HISTORY',
    route: tellerRoute('transaction-history'),
    category: 'consultations',
    implemented: false,
  },
  {
    id: 'transactionReversal',
    labelKey: 'baseTeller.operations.transactionReversal.title',
    descriptionKey: 'baseTeller.operations.transactionReversal.description',
    termsKey: 'baseTeller.operations.transactionReversal.terms',
    iconName: 'undo',
    permission: 'READ_BASE_TELLER_TRANSACTION_REVERSAL',
    route: tellerRoute('transaction-reversal'),
    category: 'consultations',
    implemented: false,
  },
  {
    id: 'denominationCatalog',
    labelKey: 'baseTeller.operations.denominationCatalog.title',
    descriptionKey: 'baseTeller.operations.denominationCatalog.description',
    termsKey: 'baseTeller.operations.denominationCatalog.terms',
    iconName: 'coins',
    permission: 'READ_BASE_TELLER_DENOMINATION_CATALOG',
    route: tellerRoute('denomination-catalog'),
    category: 'consultations',
    authorize: granted =>
      hasAllPermissions(granted, ['READ_BASE_TELLER_DENOMINATION_CATALOG']),
    implemented: false,
  },
  {
    id: 'cashRegisterClosing',
    labelKey: 'baseTeller.operations.cashRegisterClosing.title',
    descriptionKey: 'baseTeller.operations.cashRegisterClosing.description',
    termsKey: 'baseTeller.operations.cashRegisterClosing.terms',
    iconName: 'lock',
    permission: 'READ_CASHIER_CLOSING',
    route: tellerRoute('cash-register-closing'),
    category: 'closings',
    requiresOpenSession: true,
    requiresConfirmation: true,
    implemented: false,
  },
  {
    id: 'endOfDayClosing',
    labelKey: 'baseTeller.operations.endOfDayClosing.title',
    descriptionKey: 'baseTeller.operations.endOfDayClosing.description',
    termsKey: 'baseTeller.operations.endOfDayClosing.terms',
    iconName: 'moon',
    permission: 'READ_BASE_TELLER_END_OF_DAY_CLOSING',
    route: tellerRoute('end-of-day-cash-closing'),
    category: 'closings',
    requiresConfirmation: true,
    implemented: false,
  },
]

export const FREQUENT_SHORTCUTS: readonly FrequentShortcut[] = [
  'F2',
  'F3',
  'F4',
  'F5',
]

export const DEFAULT_FREQUENT_OPERATIONS: readonly FrequentOperationSlot[] = [
  { shortcut: 'F2', operationId: 'savingsDeposit' },
  { shortcut: 'F3', operationId: 'withdrawal' },
  { shortcut: 'F4', operationId: 'loanPayment' },
  { shortcut: 'F5', operationId: 'servicePayment' },
]

export function workflowById(id: string): BaseTellerWorkflow | undefined {
  return BASE_TELLER_WORKFLOWS.find(workflow => workflow.id === id)
}

export function isWorkflowAuthorized(
  workflow: BaseTellerWorkflow,
  permissions: readonly string[] | null | undefined
): boolean {
  if (!permissions) return true
  return workflow.authorize
    ? workflow.authorize(permissions)
    : hasPermission(permissions, workflow.permission)
}

export function authorizedWorkflows(
  permissions: readonly string[] | null | undefined
): readonly BaseTellerWorkflow[] {
  return BASE_TELLER_WORKFLOWS.filter(workflow =>
    isWorkflowAuthorized(workflow, permissions)
  )
}

export function workflowsInCategory(
  workflows: readonly BaseTellerWorkflow[],
  category: BaseTellerCategory
): readonly BaseTellerWorkflow[] {
  return workflows.filter(workflow => workflow.category === category)
}

export function resolveFrequentOperations(
  config: readonly FrequentOperationSlot[] | null | undefined
): readonly FrequentOperationSlot[] {
  if (!config || config.length !== FREQUENT_SHORTCUTS.length) {
    return DEFAULT_FREQUENT_OPERATIONS
  }
  const shortcuts = new Set(config.map(slot => slot.shortcut))
  const operations = new Set(config.map(slot => slot.operationId))
  const valid =
    shortcuts.size === FREQUENT_SHORTCUTS.length &&
    FREQUENT_SHORTCUTS.every(shortcut => shortcuts.has(shortcut)) &&
    operations.size === config.length &&
    config.every(slot => {
      const workflow = workflowById(slot.operationId)
      return Boolean(workflow) && !workflow?.requiresConfirmation
    })
  return valid
    ? [...config].sort(
        (a, b) =>
          FREQUENT_SHORTCUTS.indexOf(a.shortcut) -
          FREQUENT_SHORTCUTS.indexOf(b.shortcut)
      )
    : DEFAULT_FREQUENT_OPERATIONS
}

export function workflowAvailability(
  workflow: BaseTellerWorkflow,
  register: RegisterState
): WorkflowAvailability {
  if (!workflow.implemented) {
    return {
      enabled: false,
      reasonKey: workflow.trackedBy
        ? 'baseTeller.availability.trackedSeparately'
        : 'baseTeller.availability.comingSoon',
    }
  }
  if (!workflow.requiresOpenSession) {
    return { enabled: true }
  }
  if (register === 'not-opened') {
    return {
      enabled: false,
      reasonKey: 'baseTeller.availability.openRegister',
    }
  }
  if (register === 'completed') {
    return {
      enabled: false,
      reasonKey: 'baseTeller.availability.registerClosed',
    }
  }
  return { enabled: true }
}
