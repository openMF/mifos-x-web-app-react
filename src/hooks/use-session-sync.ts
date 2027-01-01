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
import {
  endOidcSession,
  forgetOidcSession,
  SIGN_OUTS_KEY,
} from '@/lib/oidc-session'
import { logout } from '@/pages/login/loginSlice'

/** The password credential, and the sign-outs of OIDC sessions. */
const SIGN_OUT_KEYS = ['mifosToken', SIGN_OUTS_KEY]

/**
 * Signs this tab out when another tab signs out, like the sign-out part of
 * the Angular web app's SessionSyncService. A sign-out elsewhere changes
 * localStorage, which reaches this tab as a storage event. The OIDC token is
 * not watched, because it is also removed when it expires and can then still
 * be renewed. A key of null means the other tab cleared all of storage.
 */
export const useSessionSync = () => {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && !SIGN_OUT_KEYS.includes(event.key)) return
      if (hasSession()) return
      // This tab's OIDC client would otherwise store its next renewed token
      // and sign the browser back in. Clearing all of storage also clears the
      // count a waiting renewal checks, so that is counted as a sign-out too.
      void (event.key === null ? endOidcSession() : forgetOidcSession())
      dispatch(logout())
      navigate('/login', { replace: true })
    }

    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [dispatch, navigate])
}
