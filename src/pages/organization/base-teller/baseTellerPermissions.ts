/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  ALL_FUNCTIONS,
  ALL_FUNCTIONS_READ,
  hasPermission,
} from '@/lib/permissions'

/**
 * Permissions that allow entering the Base Teller workspace from Organization.
 * Mirrors Angular `OrganizationComponent.baseTellerPermissions`.
 */
export const BASE_TELLER_ENTRY_PERMISSIONS: readonly string[] = [
  'READ_BASE_TELLER_FX',
  'READ_BASE_TELLER_CASH_ALLOCATION',
  'READ_BASE_TELLER_CASH_INVENTORY',
  'READ_BASE_TELLER_WITHDRAWAL',
  'READ_BASE_TELLER_CASH_TRANSFER',
  'READ_BASE_TELLER_DENOMINATION_CATALOG',
  'READ_ACCOUNTTRANSFER',
  'READ_TELLER',
  'DEPOSIT_SAVINGSACCOUNT',
  'READ_BASE_TELLER_RETURNED_CHECK_PAYMENT',
  'READ_BASE_TELLER_CREDIT_PAYMENT',
  'READ_CASHIER_CLOSING',
  'READ_GLOBAL_SETTLEMENT',
  'CREATE_CASH_DEPOSIT',
  'READ_CASH_OPERATION_HISTORY',
  'READ_CASH_HOLDINGS',
  'READ_BASE_TELLER_TRANSACTION_HISTORY',
  'READ_BASE_TELLER_END_OF_DAY_CLOSING',
  'READ_BASE_TELLER_SERVICE_PAYMENT',
]

/**
 * Strict permission check used by FX routes: only `ALL_FUNCTIONS` or the exact
 * permission qualifies (`ALL_FUNCTIONS_READ` alone is rejected).
 */
export function hasStrictPermission(
  granted: readonly string[] | null | undefined,
  permission: string
): boolean {
  if (!granted) return true
  const code = permission.trim()
  if (!code) return false
  return granted.includes(ALL_FUNCTIONS) || granted.includes(code)
}

/**
 * Checks that every listed permission is satisfied (`ALL_FUNCTIONS` grants all,
 * `ALL_FUNCTIONS_READ` satisfies `READ_*` permissions only).
 */
export function hasAllPermissions(
  granted: readonly string[] | null | undefined,
  required: readonly string[]
): boolean {
  if (!granted) return true
  if (granted.includes(ALL_FUNCTIONS)) return true
  return required.every(
    permission =>
      granted.includes(permission) ||
      (permission.startsWith('READ_') && granted.includes(ALL_FUNCTIONS_READ))
  )
}

/** True when the user can see the Base Teller entry card on /organization. */
export function canViewBaseTellerEntry(
  granted: readonly string[] | null | undefined
): boolean {
  if (!granted) return true
  return BASE_TELLER_ENTRY_PERMISSIONS.some(permission =>
    hasPermission(granted, permission)
  )
}
