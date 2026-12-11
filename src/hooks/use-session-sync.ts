/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

import { useAppDispatch } from '@/app/hook'
import { hasSession } from '@/lib/http-client'
import { endOidcSession } from '@/lib/oidc-session'
import { logout } from '@/pages/login/loginSlice'

/** The keys that hold a credential for either sign-in flow. */
const SESSION_KEYS = ['mifosToken', 'mifosOidcAccessToken']

/**
 * Signs this tab out when another tab signs out, like the sign-out part of
 * the Angular web app's SessionSyncService. Both sign-in flows keep their
 * credential in localStorage, so a sign-out elsewhere reaches this tab as a
 * storage event. A key of null means the other tab cleared all of storage.
 */
export const useSessionSync = () => {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && !SESSION_KEYS.includes(event.key)) return
      if (hasSession()) return
      // This tab's OIDC client would otherwise store its next renewed token
      // and sign the browser back in.
      void endOidcSession()
      dispatch(logout())
      navigate('/login', { replace: true })
    }

    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [dispatch, navigate])
}
