/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'

import { payChargeAmountError } from '../pay-charge-validation'

describe('payChargeAmountError', () => {
  it('needs an amount', () => {
    expect(payChargeAmountError('', 7)).toBe('amountRequired')
    expect(payChargeAmountError('   ', 7)).toBe('amountRequired')
  })

  it('needs an amount above zero', () => {
    expect(payChargeAmountError('0', 7)).toBe('amountPositive')
    expect(payChargeAmountError('-5', 7)).toBe('amountPositive')
    expect(payChargeAmountError('abc', 7)).toBe('amountPositive')
  })

  it('refuses more than is outstanding', () => {
    expect(payChargeAmountError('7.01', 7)).toBe('amountAboveOutstanding')
  })

  it('accepts a part or all of what is outstanding', () => {
    expect(payChargeAmountError('2.5', 7)).toBeNull()
    expect(payChargeAmountError('7', 7)).toBeNull()
  })

  it('checks only the amount itself when the outstanding amount is unknown', () => {
    expect(payChargeAmountError('100')).toBeNull()
  })
})
