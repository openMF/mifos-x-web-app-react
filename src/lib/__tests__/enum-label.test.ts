/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'

import { enumLabel } from '../enum-label'

describe('enumLabel', () => {
  it('shows the value Fineract returns', () => {
    const option = {
      code: 'chargeCalculationType.percent.of.amount.and.interest',
      value: '% Loan Amount + Interest',
    }
    expect(enumLabel(option)).toBe('% Loan Amount + Interest')
  })

  it('falls back to the code when there is no value', () => {
    expect(enumLabel({ code: 'chargeTimeType.disbursement' })).toBe(
      'chargeTimeType.disbursement'
    )
  })

  it('falls back to the given text when the option is missing', () => {
    expect(enumLabel(undefined)).toBe('—')
    expect(enumLabel(undefined, '')).toBe('')
  })
})
