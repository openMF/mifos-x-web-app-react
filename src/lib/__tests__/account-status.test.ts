/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import { isClosedAccount } from '../account-status'

describe('isClosedAccount', () => {
  it('counts accounts Fineract marks as closed', () => {
    expect(
      isClosedAccount({
        closed: true,
        code: 'loanStatusType.closed.obligations.met',
      })
    ).toBe(true)
  })

  it.each([
    'loanStatusType.rejected',
    'loanStatusType.withdrawn.by.client',
    'savingsAccountStatusType.rejected',
    'savingsAccountStatusType.withdrawn.by.applicant',
    'savingsAccountStatusType.pre.mature.closure',
    'shareAccountStatusType.rejected',
  ])('counts %s as closed', code => {
    expect(isClosedAccount({ closed: false, code })).toBe(true)
  })

  it.each([
    'loanStatusType.active',
    'loanStatusType.submitted.and.pending.approval',
    'savingsAccountStatusType.active',
  ])('keeps %s open', code => {
    expect(isClosedAccount({ closed: false, code })).toBe(false)
  })

  it('keeps an account with no status open', () => {
    expect(isClosedAccount(undefined)).toBe(false)
  })
})
