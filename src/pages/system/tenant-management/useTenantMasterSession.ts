/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { createContext, useContext } from 'react'
import type { MasterSessionAuth } from './tenantModel'

export interface TenantMasterSessionContextValue {
  /** Verified credential bound to its server URL; `null` when signed out. */
  auth: MasterSessionAuth | null
  username: string | null
  isSignedIn: boolean
  signIn: (
    username: string,
    password: string,
    expectedBaseUrl?: string
  ) => Promise<void>
  signOut: () => void
  /**
   * Stable error reporter; ends the master session on 401/target change only
   * when `originAuth` matches the currently active session.
   */
  reportError: (error: unknown, originAuth?: MasterSessionAuth) => string
}

export const TenantMasterSessionContext =
  createContext<TenantMasterSessionContextValue | null>(null)

export const useTenantMasterSession = () => {
  const ctx = useContext(TenantMasterSessionContext)
  if (!ctx) {
    throw new Error(
      'useTenantMasterSession must be used inside TenantMasterSessionProvider'
    )
  }
  return ctx
}
