/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from 'react-oidc-context'
import { useTranslation } from 'react-i18next'

import {
  getOidcUserManager,
  isOidcUsable,
  isSilentRenewFrame,
} from '@/lib/oidc-config'
import {
  captureTarget,
  commitOidcSession,
  getStoredAuthSessionId,
  requestTo,
} from '@/lib/http-client'
import {
  getOidcPrincipal,
  markOidcSessionEstablished,
} from '@/lib/oidc-session'
import fineract from '@/lib/axios'
import { useAppDispatch } from '@/app/hook'
import { setUser } from '@/pages/login/loginSlice'
import { toUserDetails } from '@/lib/user-details'

/**
 * Waits for the provider to finish exchanging the authorization code, then
 * routes onwards. Mirrors the Angular callback component: home on success,
 * back to login with an error otherwise.
 */
const CallbackHandler = () => {
  const auth = useAuth()
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const { t } = useTranslation('auth')
  const principal = getOidcPrincipal(auth.user)
  const providerUser =
    typeof auth.user?.toStorageString === 'function'
      ? auth.user.toStorageString()
      : undefined

  useEffect(() => {
    if (auth.isLoading) return

    const accessToken = auth.user?.access_token
    const expiresAt = auth.user?.expires_at

    // Either the exchange failed or the route was opened without a code.
    if (!auth.isAuthenticated || !accessToken) {
      if (auth.error) {
        console.error('OIDC callback failed', auth.error)
      }
      navigate('/login', { replace: true, state: { oidcError: true } })
      return
    }

    let cancelled = false
    const target = captureTarget()
    const sessionIdAtStart = getStoredAuthSessionId()

    // Signing in at the provider is not the same as being accepted by
    // Fineract: the server only honours bearer tokens when its oauth profile
    // is active. Confirm against /userdetails — as the Angular client does —
    // before handing the user a session, so a rejected token surfaces here
    // instead of as 401s on every screen of /home.
    const establishSession = async () => {
      try {
        // Validate with a request-scoped header rather than storing the token
        // first: if this component unmounts mid-request, nothing has been
        // persisted, so an unvalidated token can never survive into a reload.
        const request = requestTo(target, 'v1/userdetails')
        const response = await fineract.get(request.url, {
          headers: {
            ...request.headers,
            Authorization: `Bearer ${accessToken}`,
          },
        })
        if (cancelled) return
        if (getStoredAuthSessionId() !== sessionIdAtStart) {
          navigate('/login', { replace: true, state: { oidcError: true } })
          return
        }
        // Publish the OIDC token, target, principal, user details and session
        // identity together, clearing any previous password or two-factor
        // session.
        const details = toUserDetails(response.data)
        const session = commitOidcSession({
          accessToken,
          expiresAt,
          target,
          principal,
          details: details
            ? (details as unknown as Record<string, unknown>)
            : null,
          providerUser,
        })
        dispatch(setUser(details))
        // Only now may background renewals write to the token store.
        markOidcSessionEstablished(session.id, principal)
        navigate('/home', { replace: true })
      } catch (error) {
        if (cancelled) return
        console.error('Fineract rejected the OIDC access token', error)
        navigate('/login', { replace: true, state: { oidcError: true } })
      }
    }

    void establishSession()

    return () => {
      cancelled = true
    }
  }, [
    auth.isLoading,
    auth.isAuthenticated,
    auth.error,
    auth.user?.access_token,
    auth.user?.expires_at,
    principal,
    providerUser,
    navigate,
    dispatch,
  ])

  return (
    <div className="flex items-center justify-center h-screen text-zinc-500">
      {t('login.ssoCompleting')}
    </div>
  )
}

/**
 * Completes a renewal started by oidc-client-ts in a hidden iframe.
 *
 * silent_redirect_uri defaults to redirect_uri, so that iframe loads this
 * route. It has to post the result back to the parent window rather than run
 * the interactive flow, which would navigate inside the frame and leave the
 * renewal waiting until it timed out.
 */
const SilentRenewHandler = () => {
  useEffect(() => {
    const manager = getOidcUserManager()
    if (!manager) return

    manager.signinSilentCallback().catch(error => {
      console.error('OIDC silent renewal callback failed', error)
    })
  }, [])

  return null
}

const Callback = () => {
  if (!isOidcUsable()) {
    return <Navigate to="/login" replace />
  }

  if (isSilentRenewFrame()) {
    return <SilentRenewHandler />
  }

  return <CallbackHandler />
}

export default Callback
