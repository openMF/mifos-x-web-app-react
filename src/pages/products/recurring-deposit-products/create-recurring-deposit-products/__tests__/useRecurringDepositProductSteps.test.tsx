/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { initialRecurringDepositProductForm } from '../recurring-deposit-product-form'
import { useRecurringDepositProductSteps } from '../useRecurringDepositProductSteps'

const termsError = (
  form: Partial<typeof initialRecurringDepositProductForm>,
  savedDepositLimits?: { min?: number; max?: number }
) => {
  const { result } = renderHook(() =>
    useRecurringDepositProductSteps({
      form: {
        ...initialRecurringDepositProductForm,
        depositAmount: 100,
        interestCompoundingPeriodType: 1,
        interestPostingPeriodType: 4,
        interestCalculationType: 1,
        interestCalculationDaysInYearType: 365,
        ...form,
      },
      update: vi.fn(),
      savedDepositLimits,
    })
  )
  const terms = result.current.steps.find(
    // The products namespace isn't loaded in tests, so titles are their keys
    step => step.title.endsWith('steps.terms')
  )
  return terms?.validate?.()
}

describe('deposit limits on edit', () => {
  it('rejects clearing a stored minimum or maximum deposit amount', () => {
    expect(termsError({ minDepositAmount: undefined }, { min: 50 })).toContain(
      'depositLimitsCannotBeCleared'
    )
    expect(termsError({ maxDepositAmount: undefined }, { max: 500 })).toContain(
      'depositLimitsCannotBeCleared'
    )
  })

  it('allows changing a stored limit, and leaving an unset one empty', () => {
    expect(termsError({ minDepositAmount: 60 }, { min: 50 })).toBeNull()
    expect(termsError({}, { min: undefined, max: undefined })).toBeNull()
  })

  it('lets the create page leave both limits empty', () => {
    expect(termsError({})).toBeNull()
  })
})
