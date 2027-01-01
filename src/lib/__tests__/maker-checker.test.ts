/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'

import { isHeldForApproval } from '../maker-checker'

describe('isHeldForApproval', () => {
  it('is true when Fineract rolled the command back for approval', () => {
    expect(
      isHeldForApproval({ commandId: 42, rollbackTransaction: true })
    ).toBe(true)
  })

  it('is false for a normal save, even one with only a commandId', () => {
    expect(isHeldForApproval({ resourceId: 7, clientId: 7 })).toBe(false)
    expect(isHeldForApproval({ commandId: 42 })).toBe(false)
    expect(isHeldForApproval({ rollbackTransaction: false })).toBe(false)
    expect(isHeldForApproval(undefined)).toBe(false)
    expect(isHeldForApproval(null)).toBe(false)
  })
})
