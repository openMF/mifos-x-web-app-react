/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback } from 'react'

import { useAppSelector } from '@/app/hook'
import { hasPermission } from '@/lib/permissions'

/**
 * The signed-in user's Fineract permissions, and `can(code)` to check one.
 *
 * This only decides what the app offers. Fineract checks the user's role on
 * every request, so hiding an action is a convenience, not the protection.
 * `can()` with no code allows, so optional permissions read naturally.
 */
export const usePermissions = () => {
  const permissions = useAppSelector(state => state.auth.user?.permissions)

  const can = useCallback(
    (permission?: string) =>
      !permission || hasPermission(permissions, permission),
    [permissions]
  )

  return { can, permissions }
}
