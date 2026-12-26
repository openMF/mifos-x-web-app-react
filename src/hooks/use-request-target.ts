/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useState } from 'react'

import { captureTarget } from '@/lib/http-client'

/**
 * Keeps a page to the server and tenant it was opened in. Another tab can
 * sign in to a different one, and every later request would go there with
 * the ids this page loaded.
 *
 * Call `isSameTarget` right before a request and don't send it when it
 * returns false. `targetChanged` then stays true, even if the target changes
 * back, as data loaded meanwhile may belong to the other one.
 */
export function useRequestTarget() {
  const [target] = useState(captureTarget)
  const [targetChanged, setTargetChanged] = useState(false)

  const isSameTarget = useCallback(() => {
    const now = captureTarget()
    const same = now.server === target.server && now.tenant === target.tenant
    if (!same) setTargetChanged(true)
    return same
  }, [target])

  // the browser announces what another tab stored, so the page can say so
  // before the user tries anything
  useEffect(() => {
    window.addEventListener('storage', isSameTarget)
    return () => window.removeEventListener('storage', isSameTarget)
  }, [isSameTarget])

  return { targetChanged, isSameTarget }
}
