/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { test, expect } from '@playwright/test'
import { toIsoDate } from './form-helpers'

test.describe('toIsoDate', () => {
  test('converts the date format the specs use', () => {
    expect(toIsoDate('05 January 2024')).toBe('2024-01-05')
    expect(toIsoDate('5 december 2023')).toBe('2023-12-05')
  })

  test('leaves an ISO date as it is', () => {
    expect(toIsoDate('2024-01-05')).toBe('2024-01-05')
  })

  test('rejects anything else', () => {
    expect(() => toIsoDate('01/05/2024')).toThrow(/toIsoDate/)
    expect(() => toIsoDate('05 Smarch 2024')).toThrow(/toIsoDate/)
  })
})
