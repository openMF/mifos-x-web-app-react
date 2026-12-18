/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useSyncExternalStore } from 'react'

import {
  getAuthSession,
  subscribeAuthSession,
  type AuthSession,
} from '@/lib/http-client'

/**
 * Subscribes to the non-secret identity of the active authenticated session.
 * Returns null while signed out, mid-transition, or awaiting verification.
 */
export const useAuthSession = (): AuthSession | null =>
  useSyncExternalStore(subscribeAuthSession, getAuthSession, () => null)
