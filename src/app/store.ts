/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { configureStore } from '@reduxjs/toolkit'
import {
  getAuthSession,
  readSessionUserDetails,
  subscribeAuthSession,
} from '@/lib/http-client'
import { toUserDetails } from '@/lib/user-details'
import authReducer, {
  isInLogoutReducer,
  syncSession,
} from '@/pages/login/loginSlice'

export const store = configureStore({
  reducer: {
    auth: authReducer,
  },
})

let lastSyncKey: string | null | undefined

const syncStoreWithAuthSession = (): void => {
  const session = getAuthSession()
  if (!session) {
    if (lastSyncKey === null) return
    lastSyncKey = null
    if (!isInLogoutReducer()) {
      store.dispatch(syncSession({ isAuthenticated: false, user: null }))
    }
    return
  }

  const details = toUserDetails(readSessionUserDetails())
  const nextKey = JSON.stringify([session.id, details])
  // Confirm the committed session did not change while reading user details.
  const confirmed = getAuthSession()
  if (!confirmed || confirmed.id !== session.id) {
    if (lastSyncKey === null) return
    lastSyncKey = null
    if (!isInLogoutReducer()) {
      store.dispatch(syncSession({ isAuthenticated: false, user: null }))
    }
    return
  }

  if (nextKey === lastSyncKey) return
  lastSyncKey = nextKey
  if (!isInLogoutReducer()) {
    store.dispatch(syncSession({ isAuthenticated: true, user: details }))
  }
}

// Subscribe immediately so Redux auth state and permissions update before
// React useSyncExternalStore consumers re-render on cross-tab changes.
subscribeAuthSession(syncStoreWithAuthSession)
syncStoreWithAuthSession()

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
