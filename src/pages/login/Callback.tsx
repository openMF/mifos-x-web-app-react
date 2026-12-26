/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { resetHomeWarning } from '@/lib/home-warning'
import { useEffect } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from 'react-oidc-context'
import { useTranslation } from 'react-i18next'

import {
  getOidcUserManager,
  isOidcUsable,
  isSilentRenewFrame,
} from '@/lib/oidc-config'
import { clearAuthToken, clearOidcToken, setOidcToken } from '@/lib/http-client'
import { markOidcSessionEstablished } from '@/lib/oidc-session'
import { returnPath } from '@/lib/two-factor'
import fineract from '@/lib/axios'
import { useAppDispatch } from '@/app/hook'
import {
  clearStoredUserDetails,
  setStoredUserDetails,
  toUserDetails,
} from '@/lib/user-details'
import { setUser } from '@/pages/login/loginSlice'

/**
 * Waits for the provider to finish exchanging the authorization code, then
 * routes onwards. Mirrors the Angular callback component: the page asked for
 * (Home by default) on success, back to login with an error otherwise.
 */
const CallbackHandler = () => {
  const auth = useAuth()
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const { t } = useTranslation('auth')

  useEffect(() => {
    if (auth.isLoading) return

    const accessToken = auth.user?.access_token
    const expiresAt = auth.user?.expires_at
    // The page asked for before the provider redirect, set by OidcLoginButton.
    // A provider error response carries it too, so a retry still lands there.
    const requestedPath = returnPath({
      from:
        auth.user?.state ??
        (auth.error?.innerError as { state?: unknown } | undefined)?.state,
    })

    // Either the exchange failed or the route was opened without a code.
    if (!auth.isAuthenticated || !accessToken) {
      if (auth.error) {
        console.error('OIDC callback failed', auth.error)
      }
      clearOidcToken()
      navigate('/login', {
        replace: true,
        state: { oidcError: true, from: requestedPath },
      })
      return
    }

    let cancelled = false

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
        const response = await fineract.get('v1/userdetails', {
          headers: { Authorization: `Bearer ${accessToken}` },
        })
        if (cancelled) return
        setOidcToken(accessToken, expiresAt)
        // The same response says what this user may do. Storing it (or
        // clearing a previous user's) keeps the menus and route guards right
        // for this user, also after a reload.
        const details = toUserDetails(response.data)
        if (details) {
          setStoredUserDetails(details)
        } else {
          clearStoredUserDetails()
        }
        resetHomeWarning()
        dispatch(setUser(details))
        // Only now may background renewals write to the token store.
        markOidcSessionEstablished()
        // The OIDC session replaces any password session, so the two
        // credentials never coexist.
        clearAuthToken()
        navigate(requestedPath, { replace: true })
      } catch (error) {
        if (cancelled) return
        console.error('Fineract rejected the OIDC access token', error)
        clearOidcToken()
        navigate('/login', {
          replace: true,
          state: { oidcError: true, from: requestedPath },
        })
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
    auth.user?.state,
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
