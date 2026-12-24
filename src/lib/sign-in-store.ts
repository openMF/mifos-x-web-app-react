/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

// Only this non-secret marker persists. Logout invalidates all tab copies,
// including in suspended tabs that have not received a storage event yet.
export const SESSION_ID = 'mifosSessionId'
export const SESSION_KEYS = [
  SESSION_ID,
  'mifosUser',
  'mifosUserDetails',
  'mifosToken',
]

export const clearSessionCopy = (): void => {
  for (const key of SESSION_KEYS) sessionStorage.removeItem(key)
  sessionStorage.removeItem('mifosTwoFactorToken')
}

// A credential read can observe sign-out before the browser delivers its
// storage event. Notify the app from the same place that drops the copy.
let onSessionEnded: (() => void) | undefined

export const watchSessionChanges = (onEnd?: () => void): void => {
  onSessionEnded = onEnd
  window.addEventListener('storage', event => {
    if (event.key === SESSION_ID || event.key === null) discardStaleSession()
  })
}

export const discardStaleSession = (): boolean => {
  if (typeof sessionStorage === 'undefined') return false
  const id = sessionStorage.getItem(SESSION_ID)
  if (!id || id === localStorage.getItem(SESSION_ID)) return false
  clearSessionCopy()
  onSessionEnded?.()
  return true
}

/** The password credential: see setBasicToken in http-client. */
const TOKEN_KEY = 'mifosToken'

/**
 * Where a password sign-in is kept, as in the Angular web app: with "Remember
 * me" in localStorage, so it survives closing the browser; otherwise in
 * sessionStorage, so closing the browser signs the user out. Other tabs of
 * the same browser session get it through session-share.
 */
export const signInStore = (remember: boolean): Storage =>
  remember || typeof sessionStorage === 'undefined'
    ? localStorage
    : sessionStorage

/**
 * The store the current password sign-in is kept in. The signed-in user and
 * their details are kept beside it, so they end with it.
 */
export const credentialStore = (): Storage => {
  discardStaleSession()
  return typeof sessionStorage !== 'undefined' &&
    sessionStorage.getItem(TOKEN_KEY)
    ? sessionStorage
    : localStorage
}

/** Removes a sign-in key from both stores. */
export const removeSignInItem = (key: string): void => {
  localStorage.removeItem(key)
  if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(key)
}
