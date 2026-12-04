/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import type { GetLoanProductsTemplateResponse } from '@/fineract-api'
// The schedule fields a Fineract sandbox sends with the loan product template
import template from './fixtures/loanProductTemplate.json'
import {
  ADVANCED_PAYMENT_ALLOCATION_STRATEGY as ADVANCED,
  strategyOptionsFor,
  templateScheduleDefaults,
  withScheduleType,
  withStrategy,
} from '../loanScheduleRules'

const options = template.transactionProcessingStrategyOptions
const codes = (scheduleType?: string) =>
  strategyOptionsFor(scheduleType, options).map(option => option.code)

describe('strategyOptionsFor', () => {
  it('offers only the advanced strategy for a Progressive schedule', () => {
    expect(codes('PROGRESSIVE')).toEqual([ADVANCED])
  })

  it('offers every other strategy for a Cumulative or unset schedule', () => {
    expect(codes('CUMULATIVE')).toHaveLength(9)
    expect(codes('CUMULATIVE')).not.toContain(ADVANCED)
    expect(codes(undefined)).toEqual(codes('CUMULATIVE'))
  })
})

describe('withScheduleType', () => {
  it('switching to Progressive selects the advanced strategy and Horizontal', () => {
    expect(
      withScheduleType(
        {
          loanScheduleType: 'CUMULATIVE',
          transactionProcessingStrategyCode: 'mifos-standard-strategy',
        },
        'PROGRESSIVE',
        options,
        'HORIZONTAL'
      )
    ).toEqual({
      loanScheduleType: 'PROGRESSIVE',
      transactionProcessingStrategyCode: ADVANCED,
      loanScheduleProcessingType: 'HORIZONTAL',
    })
  })

  it('switching to Cumulative drops the advanced strategy and the processing type', () => {
    expect(
      withScheduleType(
        {
          loanScheduleType: 'PROGRESSIVE',
          transactionProcessingStrategyCode: ADVANCED,
          loanScheduleProcessingType: 'VERTICAL',
        },
        'CUMULATIVE',
        options
      )
    ).toEqual({
      loanScheduleType: 'CUMULATIVE',
      transactionProcessingStrategyCode: undefined,
    })
  })

  it('keeps a strategy the new schedule type allows', () => {
    expect(
      withScheduleType(
        { transactionProcessingStrategyCode: 'mifos-standard-strategy' },
        'CUMULATIVE',
        options
      ).transactionProcessingStrategyCode
    ).toBe('mifos-standard-strategy')
  })

  it('keeps the processing type chosen for an advanced product', () => {
    expect(
      withScheduleType(
        {
          transactionProcessingStrategyCode: ADVANCED,
          loanScheduleProcessingType: 'VERTICAL',
        },
        'PROGRESSIVE',
        options,
        'HORIZONTAL'
      ).loanScheduleProcessingType
    ).toBe('VERTICAL')
  })
})

describe('withStrategy', () => {
  it('removes the processing type with any strategy but the advanced one', () => {
    expect(
      withStrategy(
        { loanScheduleProcessingType: 'HORIZONTAL' },
        'mifos-standard-strategy'
      )
    ).toEqual({ transactionProcessingStrategyCode: 'mifos-standard-strategy' })
  })
})

describe('templateScheduleDefaults', () => {
  it('reads the defaults the generated client leaves out', () => {
    // The generated client types the strategy options as a Set, which JSON is not
    const response = template as unknown as GetLoanProductsTemplateResponse
    expect(templateScheduleDefaults(response)).toEqual({
      scheduleType: 'CUMULATIVE',
      processingType: 'HORIZONTAL',
    })
  })
})
