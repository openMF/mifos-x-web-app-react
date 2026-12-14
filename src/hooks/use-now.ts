/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { useEffect, useMemo, useState } from 'react'

/**
 * The clock, read once a second while `active`, and again the moment it
 * becomes active: what it returns is never a reading from before then.
 */
export function useNow(active: boolean): number {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => setTick(count => count + 1), 1000)
    return () => clearInterval(timer)
  }, [active])
  // `tick` and `active` are what make this a new reading.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => Date.now(), [tick, active])
}
