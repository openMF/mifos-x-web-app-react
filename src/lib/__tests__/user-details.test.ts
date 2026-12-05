/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  clearStoredUserDetails,
  getStoredUserDetails,
  setStoredUserDetails,
  toUserDetails,
} from '../user-details'

/** What POST /authentication answers for a password sign-in. */
const signInResponse = {
  username: 'teller',
  userId: 5,
  base64EncodedAuthenticationKey: 'dGVsbGVyOnBhc3N3b3Jk',
  authenticated: true,
  officeId: 1,
  officeName: 'Head Office',
  staffDisplayName: 'Doe, Jane',
  roles: [{ id: 3, name: 'Teller', description: 'Front desk' }],
  permissions: ['READ_LOAN', 'REPAYMENT_LOAN'],
  shouldRenewPassword: false,
}

let stored: Record<string, string>

beforeEach(() => {
  stored = {}
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored[key] ?? null,
    setItem: (key: string, value: string) => {
      stored[key] = value
    },
    removeItem: (key: string) => {
      delete stored[key]
    },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('toUserDetails', () => {
  it('keeps who signed in and their permissions', () => {
    expect(toUserDetails(signInResponse)).toEqual({
      userId: 5,
      username: 'teller',
      officeId: 1,
      officeName: 'Head Office',
      staffId: undefined,
      staffDisplayName: 'Doe, Jane',
      roles: [{ id: 3, name: 'Teller', description: 'Front desk' }],
      permissions: ['READ_LOAN', 'REPAYMENT_LOAN'],
    })
  })

  it('never keeps the credential', () => {
    expect(JSON.stringify(toUserDetails(signInResponse))).not.toContain(
      signInResponse.base64EncodedAuthenticationKey
    )
  })

  it('is null without a permission list, rather than a user with none', () => {
    expect(toUserDetails({ username: 'teller' })).toBeNull()
    expect(toUserDetails(null)).toBeNull()
    expect(toUserDetails('teller')).toBeNull()
  })

  it('drops permission entries that are not codes', () => {
    expect(
      toUserDetails({ permissions: ['READ_LOAN', 7, null] })?.permissions
    ).toEqual(['READ_LOAN'])
  })
})

describe('stored user details', () => {
  it('survive a reload until they are cleared', () => {
    const details = toUserDetails(signInResponse)!
    setStoredUserDetails(details)
    expect(getStoredUserDetails()).toEqual(details)

    clearStoredUserDetails()
    expect(getStoredUserDetails()).toBeNull()
  })

  it('are removed, not left from the previous user, when storage is full', () => {
    stored.mifosUserDetails = JSON.stringify({ permissions: ['ALL_FUNCTIONS'] })
    vi.mocked(localStorage).setItem = () => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    }

    expect(() =>
      setStoredUserDetails(toUserDetails(signInResponse)!)
    ).not.toThrow()
    expect(getStoredUserDetails()).toBeNull()
  })

  it('are null when the stored value is unreadable', () => {
    stored.mifosUserDetails = '{not json'
    expect(getStoredUserDetails()).toBeNull()
  })
})
