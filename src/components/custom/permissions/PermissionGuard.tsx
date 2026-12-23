/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

import { usePermissions } from '@/hooks/use-permissions'
import { routePermission } from '@/lib/route-permissions'
import NotAuthorized from '@/pages/not-authorized/NotAuthorized'

/**
 * Shows the page only when the signed-in user's role allows it.
 *
 * Hiding a menu item does not stop someone opening its page from a bookmark,
 * the history or a shared link; this does, before the page loads its form.
 */
export const PermissionGuard = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation()
  const { can } = usePermissions()

  const permission = routePermission(pathname)
  if (!can(permission)) {
    return <NotAuthorized permission={permission} />
  }

  return <>{children}</>
}

/** Renders `children` only when the user has `permission`. */
export const RequirePermission = ({
  permission,
  children,
}: {
  permission: string
  children: ReactNode
}) => {
  const { can } = usePermissions()
  if (!can(permission)) {
    return <NotAuthorized permission={permission} />
  }
  return <>{children}</>
}

/** Renders `children` only when the user has `permission`. */
export const HasPermission = ({
  permission,
  children,
  fallback = null,
}: {
  permission: string
  children: ReactNode
  fallback?: ReactNode
}) => {
  const { can } = usePermissions()
  return <>{can(permission) ? children : fallback}</>
}
