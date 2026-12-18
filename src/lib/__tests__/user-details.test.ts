/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'

import { toUserDetails } from '../user-details'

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
