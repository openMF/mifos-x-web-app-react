/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useState } from 'react'

/**
 * These dialogs open without a DialogTrigger, so Radix cannot tell what to
 * focus on close. Remember the opener and hand focus back to it.
 */
export const useReturnFocus = () => {
  const [opener] = useState(() => document.activeElement as HTMLElement | null)
  return (event: Event) => {
    event.preventDefault()
    opener?.focus()
  }
}
