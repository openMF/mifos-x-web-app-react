/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { credentialStore, removeSignInItem } from './sign-in-store'

/**
 * Who is signed in, as Fineract reported it at sign-in (POST /authentication
 * for a password, GET /userdetails for OIDC).
 *
 * Kept next to the credential (see credentialStore) so it survives a reload:
 * the route guards, the action menus and the Copilot read the permissions
 * from here, and without them after a reload every user would be offered
 * every action again.
 *
 * Only these fields are kept. The sign-in response also carries the
 * credential itself (base64EncodedAuthenticationKey), which must not be
 * stored a second time.
 */
export interface UserDetails {
  userId?: number
  username?: string
  officeId?: number
  officeName?: string
  staffId?: number
  staffDisplayName?: string
  roles?: { id?: number; name?: string; description?: string }[]
  permissions: string[]
}

const USER_DETAILS_KEY = 'mifosUserDetails'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const optionalNumber = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined

const optionalString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined

/**
 * The fields the app keeps from a Fineract sign-in or userdetails response,
 * or null when the response does not list the user's permissions. Without the
 * list there is nothing to check against, so it is not treated as a user with
 * no permissions.
 */
export const toUserDetails = (data: unknown): UserDetails | null => {
  if (!isRecord(data) || !Array.isArray(data.permissions)) return null

  const roles = Array.isArray(data.roles)
    ? data.roles.filter(isRecord).map(role => ({
        id: optionalNumber(role.id),
        name: optionalString(role.name),
        description: optionalString(role.description),
      }))
    : undefined

  return {
    userId: optionalNumber(data.userId),
    username: optionalString(data.username),
    officeId: optionalNumber(data.officeId),
    officeName: optionalString(data.officeName),
    staffId: optionalNumber(data.staffId),
    staffDisplayName: optionalString(data.staffDisplayName),
    roles,
    permissions: data.permissions.filter(
      (permission): permission is string => typeof permission === 'string'
    ),
  }
}

/** The stored details, or null when none are stored or they are unreadable. */
export const getStoredUserDetails = (): UserDetails | null => {
  try {
    const raw = credentialStore().getItem(USER_DETAILS_KEY)
    return raw ? toUserDetails(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

/**
 * Stores the details for the next reload. Storage can be full or blocked;
 * the sign-in still succeeds, and the previous user's details are removed so
 * they are never applied to this user.
 */
export const setStoredUserDetails = (details: UserDetails): void => {
  try {
    const store = credentialStore()
    removeSignInItem(USER_DETAILS_KEY)
    store.setItem(USER_DETAILS_KEY, JSON.stringify(details))
  } catch {
    clearStoredUserDetails()
  }
}

export const clearStoredUserDetails = (): void => {
  try {
    removeSignInItem(USER_DETAILS_KEY)
  } catch {
    // Nothing stored that could be read back either.
  }
}
