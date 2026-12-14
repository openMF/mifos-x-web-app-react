/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/** Grants every permission: the super user role. */
export const ALL_FUNCTIONS = 'ALL_FUNCTIONS'

/** Grants every READ_ permission. */
export const ALL_FUNCTIONS_READ = 'ALL_FUNCTIONS_READ'

/**
 * Whether the signed-in user's permissions allow `permission`, by the same
 * rules as the Angular web app's HasPermissionDirective:
 *
 * - ALL_FUNCTIONS allows everything;
 * - ALL_FUNCTIONS_READ allows any READ_ permission;
 * - otherwise the exact code must be granted.
 *
 * `granted` is null or undefined when the app does not know the user's
 * permissions: for a session signed in before they were stored, and for a
 * sign-in response that does not list them. Those users are not locked out
 * of the app: everything is allowed, as it was before, and Fineract still
 * refuses what the role does not allow.
 */
export const hasPermission = (
  granted: readonly string[] | null | undefined,
  permission: string
): boolean => {
  if (!granted) return true

  const code = permission.trim()
  if (!code) return false

  if (granted.includes(ALL_FUNCTIONS)) return true
  if (code.startsWith('READ_') && granted.includes(ALL_FUNCTIONS_READ)) {
    return true
  }
  return granted.includes(code)
}
