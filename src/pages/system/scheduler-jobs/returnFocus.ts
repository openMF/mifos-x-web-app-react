/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * These dialogs open without a DialogTrigger, so Radix cannot tell what to
 * focus on close. Hand focus to the button that opened the dialog, or to the
 * fallback when that button is gone or disabled by now.
 */
export const returnFocus =
  (opener: HTMLElement | null, fallback: HTMLElement | null) =>
  (event: Event) => {
    event.preventDefault()
    const usable = opener?.isConnected && !opener.matches(':disabled')
    ;(usable ? opener : fallback)?.focus()
  }
