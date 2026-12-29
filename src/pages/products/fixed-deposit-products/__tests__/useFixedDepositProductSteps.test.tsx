/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import {
  createInitialForm,
  type FixedDepositProductForm,
} from '../create-fixed-deposit-product/fixed-deposit-product-form'
import { useFixedDepositProductSteps } from '../create-fixed-deposit-product/useFixedDepositProductSteps'

const stepError = (
  stepKey: string,
  form: Partial<FixedDepositProductForm>,
  savedDepositLimits?: { min?: number; max?: number }
) => {
  const { result } = renderHook(() =>
    useFixedDepositProductSteps({
      formData: {
        ...createInitialForm(),
        depositAmount: 100,
        interestCompoundingPeriodType: 1,
        interestPostingPeriodType: 4,
        interestCalculationType: 1,
        interestCalculationDaysInYearType: 365,
        ...form,
      },
      onChange: vi.fn(),
      template: undefined,
      savedDepositLimits,
    })
  )
  const step = result.current.steps.find(
    // The products namespace isn't loaded in tests, so titles are their keys
    candidate => candidate.title.endsWith(`steps.${stepKey}`)
  )
  return step?.validate?.()
}

describe('deposit limits on edit', () => {
  it('rejects clearing a stored minimum or maximum deposit amount', () => {
    expect(
      stepError('terms', { minDepositAmount: undefined }, { min: 50 })
    ).toContain('depositLimitsCannotBeCleared')
    expect(
      stepError('terms', { maxDepositAmount: undefined }, { max: 500 })
    ).toContain('depositLimitsCannotBeCleared')
  })

  it('allows changing a stored limit, and leaving an unset one empty', () => {
    expect(stepError('terms', { minDepositAmount: 60 }, { min: 50 })).toBeNull()
    expect(
      stepError('terms', {}, { min: undefined, max: undefined })
    ).toBeNull()
  })

  it('lets the create page leave both limits empty', () => {
    expect(stepError('terms', {})).toBeNull()
  })
})

describe('chart name', () => {
  const chart = {
    name: '',
    description: '',
    fromDate: '2026-01-01',
    endDate: '',
    isPrimaryGroupingByAmount: false,
    chartSlabs: [{ periodType: 2, fromPeriod: 1, annualInterestRate: 5 }],
  }

  it('is required for a chart the product already has', () => {
    expect(
      stepError('interestRateChart', { chart: { ...chart, id: 7 } })
    ).toContain('validation.required')
  })

  it('stays optional for a new chart', () => {
    expect(stepError('interestRateChart', { chart })).toBeNull()
  })
})
