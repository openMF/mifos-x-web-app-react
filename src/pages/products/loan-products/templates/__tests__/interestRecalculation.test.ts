/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import type { FormKey, FormState } from '../config/formState'
import {
  ON_DAY,
  recalculationChoices,
  recalculationError,
  recalculationFieldShows,
  recalculationOptions,
  withAllowedRescheduleStrategy,
  withRecalculationDefaults,
} from '../config/interestRecalculation'
import { initialStateFor } from '../config/profiles'
import { TEMPLATE_STEPS, type TemplateField } from '../config/steps'
// tenant2's interest recalculation options
import tenantOptions from './fixtures/interestRecalculationOptions.json'

const options = recalculationOptions(tenantOptions)

const auto = (changes: Partial<FormState> = {}): FormState => ({
  ...initialStateFor('auto'),
  isInterestRecalculationEnabled: true,
  ...changes,
})

const fieldFor = (key: FormKey): TemplateField => {
  const field = TEMPLATE_STEPS.flatMap(step => step.fields).find(
    candidate => candidate.key === key
  )
  if (!field) throw new Error(`no field ${key}`)
  return field
}

const cumulative = {
  loanScheduleType: 'Cumulative',
  transactionProcessingStrategyCode: 'mifos-standard-strategy',
}

describe('recalculationOptions', () => {
  it('reads each list as ids and the template’s names, in its order', () => {
    expect(
      options.rescheduleStrategyTypeOptions.map(option => option.id)
    ).toEqual([3, 2, 1, 4])
    expect(options.preClosureInterestCalculationStrategyOptions[0]).toEqual({
      id: 1,
      name: 'Till Pre-Close Date',
    })
  })

  it('takes sets as well as arrays, and gives an empty list for a missing one', () => {
    const read = recalculationOptions({
      interestRecalculationFrequencyTypeOptions: new Set([
        { id: 1, value: 'Same as repayment period' },
      ]),
    })

    expect(read.interestRecalculationFrequencyTypeOptions).toEqual([
      { id: 1, name: 'Same as repayment period' },
    ])
    expect(read.interestRecalculationNthDayTypeOptions).toEqual([])
  })
})

describe('recalculationFieldShows', () => {
  it('shows none of the family while recalculation is off', () => {
    const off = auto({ isInterestRecalculationEnabled: false })

    expect(
      recalculationFieldShows('preClosureInterestCalculationStrategy', off)
    ).toBe(false)
    expect(
      recalculationFieldShows('isArrearsBasedOnOriginalSchedule', off)
    ).toBe(false)
  })

  it('shows the compounding frequency only while something compounds', () => {
    const key = 'recalculationCompoundingFrequencyType'

    expect(
      recalculationFieldShows(
        key,
        auto({ interestRecalculationCompoundingMethod: 0 })
      )
    ).toBe(false)
    expect(
      recalculationFieldShows(
        key,
        auto({ interestRecalculationCompoundingMethod: '1' })
      )
    ).toBe(true)
  })

  it.each<[string, number, number | '', FormKey[]]>([
    ['same as repayment', 1, '', []],
    ['daily', 2, '', ['recalculationRestFrequencyInterval']],
    [
      'weekly',
      3,
      '',
      [
        'recalculationRestFrequencyInterval',
        'recalculationRestFrequencyDayOfWeekType',
      ],
    ],
    [
      'monthly on an nth weekday',
      4,
      1,
      [
        'recalculationRestFrequencyInterval',
        'recalculationRestFrequencyNthDayType',
        'recalculationRestFrequencyDayOfWeekType',
      ],
    ],
    [
      'monthly on a day',
      4,
      ON_DAY,
      [
        'recalculationRestFrequencyInterval',
        'recalculationRestFrequencyNthDayType',
        'recalculationRestFrequencyOnDayType',
      ],
    ],
  ])(
    'shows a %s rest frequency’s details',
    (_name, frequency, nthDay, shown) => {
      const form = auto({
        recalculationRestFrequencyType: frequency,
        recalculationRestFrequencyNthDayType: nthDay,
      })
      const details: FormKey[] = [
        'recalculationRestFrequencyInterval',
        'recalculationRestFrequencyNthDayType',
        'recalculationRestFrequencyDayOfWeekType',
        'recalculationRestFrequencyOnDayType',
      ]

      expect(details.filter(key => recalculationFieldShows(key, form))).toEqual(
        shown
      )
    }
  )

  it('shows the past due rule for Progressive only', () => {
    const key = 'disallowInterestCalculationOnPastDue'

    expect(recalculationFieldShows(key, auto())).toBe(true)
    expect(recalculationFieldShows(key, auto(cumulative))).toBe(false)
  })
})

describe('recalculationChoices', () => {
  const reschedule = fieldFor('rescheduleStrategyMethod')

  it('offers Progressive only "Adjust last, unpaid period"', () => {
    expect(recalculationChoices(reschedule, auto(), options)).toEqual([4])
  })

  it('offers Cumulative every other strategy', () => {
    expect(recalculationChoices(reschedule, auto(cumulative), options)).toEqual(
      [3, 2, 1]
    )
  })

  it('adds "on day" to the nth day lists', () => {
    expect(
      recalculationChoices(
        fieldFor('recalculationRestFrequencyNthDayType'),
        auto(),
        options
      )
    ).toEqual([1, 2, 3, 4, -1, ON_DAY])
  })

  it('offers the days of the month for "on day"', () => {
    const choices = recalculationChoices(
      fieldFor('recalculationCompoundingFrequencyOnDayType'),
      auto(),
      options
    )

    expect(choices[0]).toBe(1)
    expect(choices.at(-1)).toBe(28)
  })
})

describe('withRecalculationDefaults', () => {
  it('starts each shown select at its first choice', () => {
    const form = withRecalculationDefaults(auto(), options)

    expect(form.preClosureInterestCalculationStrategy).toBe(1)
    expect(form.rescheduleStrategyMethod).toBe(4)
    expect(form.interestRecalculationCompoundingMethod).toBe(0)
    expect(form.recalculationRestFrequencyType).toBe(1)
    // Hidden behind "None" and "Same as repayment period"
    expect(form.recalculationCompoundingFrequencyType).toBe('')
    expect(form.recalculationRestFrequencyNthDayType).toBe('')
  })

  it('fills what a newly chosen frequency shows, and keeps what is set', () => {
    const form = withRecalculationDefaults(
      auto({
        preClosureInterestCalculationStrategy: 2,
        recalculationRestFrequencyType: 4,
      }),
      options
    )

    expect(form.preClosureInterestCalculationStrategy).toBe(2)
    expect(form.recalculationRestFrequencyNthDayType).toBe(1)
    expect(form.recalculationRestFrequencyDayOfWeekType).toBe(7)
    // Intervals are typed, not chosen
    expect(form.recalculationRestFrequencyInterval).toBe('')
  })

  it('leaves the form alone while recalculation is off', () => {
    const off = auto({ isInterestRecalculationEnabled: false })

    expect(withRecalculationDefaults(off, options)).toBe(off)
  })
})

describe('withAllowedRescheduleStrategy', () => {
  it('moves the strategy to one the schedule type takes', () => {
    expect(
      withAllowedRescheduleStrategy(
        auto({ ...cumulative, rescheduleStrategyMethod: 4 }),
        options
      ).rescheduleStrategyMethod
    ).toBe(3)
    expect(
      withAllowedRescheduleStrategy(
        auto({ rescheduleStrategyMethod: 2 }),
        options
      ).rescheduleStrategyMethod
    ).toBe(4)
  })

  it('keeps a strategy the schedule type takes', () => {
    const form = auto({ ...cumulative, rescheduleStrategyMethod: '1' })

    expect(withAllowedRescheduleStrategy(form, options)).toBe(form)
  })
})

describe('recalculationError, for what Fineract refuses', () => {
  const compounding = (changes: Partial<FormState> = {}) =>
    auto({
      interestRecalculationCompoundingMethod: 1,
      recalculationCompoundingFrequencyType: 4,
      recalculationCompoundingFrequencyInterval: 1,
      repaymentFrequencyType: 2,
      repaymentEvery: 1,
      ...changes,
    })

  it('refuses recalculation with equal amortization', () => {
    expect(
      recalculationError(
        'isInterestRecalculationEnabled',
        auto({ isEqualAmortization: true })
      )
    ).toBe('recalculationWithEqualAmortization')
  })

  it('refuses recalculation unless interest is daily or partial periods count', () => {
    const key = 'isInterestRecalculationEnabled'
    const monthly = {
      interestCalculationPeriodType: 1,
      allowPartialPeriodInterestCalculation: false,
    }

    expect(recalculationError(key, auto(monthly))).toBe('recalculationPeriod')
    expect(
      recalculationError(
        key,
        auto({ ...monthly, allowPartialPeriodInterestCalculation: true })
      )
    ).toBeNull()
    expect(
      recalculationError(
        key,
        auto({ ...monthly, interestCalculationPeriodType: 0 })
      )
    ).toBeNull()
    expect(
      recalculationError(
        key,
        auto({ ...monthly, isInterestRecalculationEnabled: false })
      )
    ).toBeNull()
  })

  it.each<[string, number, number, boolean]>([
    ['monthly compounding on monthly repayments', 4, 2, true],
    ['weekly compounding on weekly repayments', 3, 1, true],
    ['daily compounding on daily repayments', 2, 0, true],
    ['compounding as repayments', 1, 6, true],
    ['monthly compounding on weekly repayments', 4, 1, false],
    ['monthly compounding on semi-monthly repayments', 4, 6, false],
  ])('%s: allowed %s', (_name, frequency, repayment, allowed) => {
    expect(
      recalculationError(
        'recalculationCompoundingFrequencyType',
        compounding({
          recalculationCompoundingFrequencyType: frequency,
          repaymentFrequencyType: repayment,
        })
      )
    ).toBe(allowed ? null : 'compoundingFrequency')
  })

  it('refuses a compounding interval that is not a multiple of "repaid every"', () => {
    const key = 'recalculationCompoundingFrequencyInterval'

    expect(
      recalculationError(
        key,
        compounding({
          repaymentEvery: 2,
          recalculationCompoundingFrequencyInterval: 3,
        })
      )
    ).toBe('compoundingInterval')
    expect(
      recalculationError(
        key,
        compounding({
          repaymentEvery: 2,
          recalculationCompoundingFrequencyInterval: 4,
        })
      )
    ).toBeNull()
  })

  it('says nothing about a hidden compounding field', () => {
    const none = compounding({
      interestRecalculationCompoundingMethod: 0,
      repaymentFrequencyType: 1,
      repaymentEvery: 2,
      recalculationCompoundingFrequencyInterval: 3,
    })

    expect(
      recalculationError('recalculationCompoundingFrequencyType', none)
    ).toBeNull()
    expect(
      recalculationError('recalculationCompoundingFrequencyInterval', none)
    ).toBeNull()
  })
})
