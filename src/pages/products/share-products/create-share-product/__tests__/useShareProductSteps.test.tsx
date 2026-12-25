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
  toShareProductForm,
  type ShareProductForm,
  type ShareProductResponse,
} from '../share-product-form'
import { useShareProductSteps } from '../useShareProductSteps'

// A product Fineract accepted on create with every optional value at 0
const zeroProduct: ShareProductResponse = {
  name: 'Zero Shares',
  shortName: 'ZSH',
  description: 'Saved with zeros',
  currency: { code: 'USD', decimalPlaces: 2, inMultiplesOf: 0 },
  totalShares: 1000,
  totalSharesIssued: 500,
  unitPrice: 10,
  minimumShares: 0,
  nominalShares: 10,
  maximumShares: 100,
  lockinPeriod: 0,
  lockPeriodTypeEnum: { id: 2, value: 'Months' },
  minimumActivePeriod: 0,
  minimumActivePeriodForDividendsTypeEnum: { id: 0, value: 'Days' },
  accountingRule: { id: 1, value: 'NONE' },
}

const errors = (form: ShareProductForm, saved?: ShareProductForm) => {
  const { result } = renderHook(() =>
    useShareProductSteps({ form, update: vi.fn(), saved })
  )
  // The products namespace isn't loaded in tests, so titles are their keys
  const step = (name: string) =>
    result.current.steps.find(s => s.title.endsWith(`steps.${name}`))
  return {
    currency: step('currency')?.validate?.(),
    settings: step('settings')?.validate?.(),
  }
}

describe('saved zeros on edit', () => {
  const saved = toShareProductForm(zeroProduct)

  it('accepts a product saved with zeros when they are left unchanged', () => {
    expect(errors({ ...saved, description: 'Changed' }, saved)).toEqual({
      currency: null,
      settings: null,
    })
  })

  it('still rejects a new 0', () => {
    const fromOne = { ...saved, inMultiplesOf: 1, lockinPeriodFrequency: 1 }
    const result = errors(
      { ...fromOne, inMultiplesOf: 0, lockinPeriodFrequency: 0 },
      fromOne
    )

    expect(result.currency).toContain('inMultiplesOfInvalid')
    expect(result.settings).toContain('lockinPeriodInvalid')
  })

  it('keeps the create page rules for zeros', () => {
    const result = errors(saved)

    expect(result.currency).toContain('inMultiplesOfInvalid')
    expect(result.settings).toContain('minimumActivePeriodInvalid')
  })
})
