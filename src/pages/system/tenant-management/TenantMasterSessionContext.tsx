/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import {
  getMasterSessionGeneration,
  invalidateMasterSessions,
  subscribeMasterSessionInvalidation,
} from '@/lib/tenant-master-logout'
import {
  getTenantErrorStatus,
  tenantManagementErrorCode,
  tenantManagementErrorKey,
  tenantManagementErrorMessage,
} from './tenantErrors'
import { verifyMasterCredentials } from './tenantManagementApi'
import {
  encodeMasterCredential,
  getTenantManagementBaseUrl,
} from './tenantMasterSession'
import type { MasterSessionAuth } from './tenantModel'
import {
  TenantMasterSessionContext,
  type TenantMasterSessionContextValue,
} from './useTenantMasterSession'

interface ActiveMasterSession {
  auth: MasterSessionAuth
  username: string
}

export const TenantMasterSessionProvider = ({
  children,
}: {
  children: ReactNode
}) => {
  const { t, i18n } = useTranslation('organization')
  // Kept strictly in memory so the reusable Basic credential is never persisted
  // to sessionStorage or localStorage.
  const [session, setSession] = useState<ActiveMasterSession | null>(null)
  const sessionRef = useRef<ActiveMasterSession | null>(null)
  const pendingSignInRef = useRef<AbortController | null>(null)
  const mountGenRef = useRef(0)

  // Keep translation refs current without changing reportError's identity on
  // language switches (which would otherwise reset unsaved forms).
  const tRef = useRef(t)
  const i18nRef = useRef(i18n)
  useEffect(() => {
    tRef.current = t
    i18nRef.current = i18n
  }, [i18n, t])

  const clearLocalSession = useCallback(() => {
    mountGenRef.current += 1
    pendingSignInRef.current?.abort()
    pendingSignInRef.current = null
    sessionRef.current = null
    setSession(null)
  }, [])

  useEffect(() => {
    const unsubscribe = subscribeMasterSessionInvalidation(clearLocalSession)
    return () => {
      unsubscribe()
      clearLocalSession()
    }
  }, [clearLocalSession])

  const signIn = useCallback(
    async (username: string, password: string, expectedBaseUrl?: string) => {
      const baseUrl = getTenantManagementBaseUrl()
      // Refuse the very first credential send if another tab switched servers
      // after the sign-in screen displayed the target URL.
      if (expectedBaseUrl !== undefined && baseUrl !== expectedBaseUrl) {
        const error = new Error(
          'Server changed before master sign-in. Please verify the target server and try again.'
        )
        error.name = 'MasterTargetChangedError'
        throw error
      }

      pendingSignInRef.current?.abort()
      const controller = new AbortController()
      pendingSignInRef.current = controller

      const startGlobalGen = getMasterSessionGeneration()
      const startMountGen = mountGenRef.current
      const token = encodeMasterCredential(username, password)
      const auth: MasterSessionAuth = { token, baseUrl }

      try {
        await verifyMasterCredentials(auth, controller.signal)
        // Do not restore master access if logout, unmount, another sign-in, or a
        // server switch occurred while verification was in flight.
        if (
          controller.signal.aborted ||
          pendingSignInRef.current !== controller ||
          startGlobalGen !== getMasterSessionGeneration() ||
          startMountGen !== mountGenRef.current ||
          baseUrl !== getTenantManagementBaseUrl()
        ) {
          return
        }
        const next: ActiveMasterSession = { auth, username }
        sessionRef.current = next
        setSession(next)
      } finally {
        if (pendingSignInRef.current === controller) {
          pendingSignInRef.current = null
        }
      }
    },
    []
  )

  const signOut = useCallback(() => {
    clearLocalSession()
    invalidateMasterSessions({ broadcast: false })
  }, [clearLocalSession])

  const reportError = useCallback(
    (error: unknown, originAuth?: MasterSessionAuth): string => {
      const status = getTenantErrorStatus(error)
      const isTargetChanged =
        error instanceof Error && error.name === 'MasterTargetChangedError'
      // Only clear the live session when the failing request belonged to it so
      // a delayed 401 from an older session cannot sign out a replacement.
      const isCurrentSession =
        originAuth !== undefined && sessionRef.current?.auth === originAuth
      if ((status === 401 || isTargetChanged) && isCurrentSession) {
        signOut()
      }
      if (isTargetChanged) {
        const message = tRef.current('tenantManagement.errors.unauthorized')
        toast.error(message)
        return message
      }
      const code = tenantManagementErrorCode(error)
      let message: string | null = null
      if (code) {
        const fullKey = `organization:tenantManagement.errorCodes.${code}`
        if (i18nRef.current.exists(fullKey)) {
          message = String(tRef.current(fullKey, { defaultValue: '' }))
        }
      }
      if (!message) {
        const fallbackKey = tenantManagementErrorKey(status)
        const fallbackText =
          fallbackKey === 'unauthorized'
            ? tRef.current('tenantManagement.errors.unauthorized')
            : fallbackKey === 'notAvailable'
              ? tRef.current('tenantManagement.errors.notAvailable')
              : tRef.current('tenantManagement.errors.unknown')
        message = tenantManagementErrorMessage(error) || fallbackText
      }
      toast.error(message)
      return message
    },
    [signOut]
  )

  const value = useMemo<TenantMasterSessionContextValue>(
    () => ({
      auth: session?.auth ?? null,
      username: session?.username ?? null,
      isSignedIn: Boolean(session),
      signIn,
      signOut,
      reportError,
    }),
    [reportError, session, signIn, signOut]
  )

  return (
    <TenantMasterSessionContext.Provider value={value}>
      {children}
    </TenantMasterSessionContext.Provider>
  )
}
