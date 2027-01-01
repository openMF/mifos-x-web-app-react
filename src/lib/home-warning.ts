/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
const HOME_WARNING_KEY = 'mifosHomeWarningShown'
let shown = false

export const hasShownHomeWarning = (): boolean => {
  try {
    return shown || sessionStorage.getItem(HOME_WARNING_KEY) === 'true'
  } catch {
    return shown
  }
}

export const markHomeWarningShown = (): void => {
  shown = true
  try {
    sessionStorage.setItem(HOME_WARNING_KEY, 'true')
  } catch {
    // Still show only once during this page session if storage is unavailable.
  }
}

/** Called only after a completed interactive sign-in, never token renewal. */
export const resetHomeWarning = (): void => {
  shown = false
  try {
    sessionStorage.removeItem(HOME_WARNING_KEY)
  } catch {
    // The in-memory state also resets when storage is unavailable.
  }
}
