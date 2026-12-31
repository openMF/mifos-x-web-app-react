/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import {
  CYCLE_TERMS,
  cycleReducer,
  cycleRowErrors,
  cycleTermsFor,
  firstCycleProblem,
  NO_CYCLES,
  withLoanCycles,
  type CycleRow,
  type CycleState,
  type CycleTerm,
} from '../cycleModel'
// What Angular's own loan cycle step sends for the rows in `typed`, each
// [condition, loan cycle, minimum, default, maximum], with the option on and off
import angular from './fixtures/angular-loan-cycle-lists.json'

type Values = [min: string, typical: string, max: string]

/** The state after adding a row for each `values` and typing them in. */
const typed = (lists: Partial<Record<CycleTerm, Values[]>>): CycleState =>
  CYCLE_TERMS.reduce((state, term) => {
    const wanted = lists[term] ?? []
    let next = state
    while (next.rows[term].length < wanted.length) {
      next = cycleReducer(next, { type: 'add', term })
    }
    return next.rows[term].reduce(
      (filling, { id }, index) =>
        (['min', 'default', 'max'] as const).reduce(
          (current, value, column) =>
            cycleReducer(current, {
              type: 'change',
              term,
              id,
              value,
              text: wanted[index][column],
            }),
          filling
        ),
      next
    )
  }, NO_CYCLES)

const row = ([min, typical, max]: Values): CycleRow => ({
  id: 1,
  min,
  default: typical,
  max,
})

const defaults = (state: CycleState) =>
  state.rows.principal.map(({ default: typical }) => typical)

const THREE_LOANS = typed({
  principal: [
    ['', '100', ''],
    ['', '200', ''],
    ['', '300', ''],
  ],
})

describe('cycleReducer', () => {
  it('starts a list with two rows, then adds one at a time', () => {
    const first = cycleReducer(NO_CYCLES, { type: 'add', term: 'principal' })
    const second = cycleReducer(first, { type: 'add', term: 'principal' })

    expect(first.rows.principal).toHaveLength(2)
    expect(second.rows.principal).toHaveLength(3)
    expect(second.rows.numberOfRepayments).toEqual([])
    expect(second.rows.interestRate).toEqual([])
  })

  it('removes the row asked for and keeps what the others hold', () => {
    const { id } = THREE_LOANS.rows.principal[1]

    expect(
      defaults(
        cycleReducer(THREE_LOANS, { type: 'remove', term: 'principal', id })
      )
    ).toEqual(['100', '300'])
  })

  it('keeps the last two rows, as Fineract refuses one alone', () => {
    const two = typed({
      principal: [
        ['', '100', ''],
        ['', '200', ''],
      ],
    })

    expect(
      cycleReducer(two, {
        type: 'remove',
        term: 'principal',
        id: two.rows.principal[0].id,
      })
    ).toBe(two)
  })

  it('empties only the list cleared', () => {
    const state = typed({
      principal: [
        ['', '100', ''],
        ['', '200', ''],
      ],
      interestRate: [
        ['', '20', ''],
        ['', '18', ''],
      ],
    })

    const cleared = cycleReducer(state, { type: 'clear', term: 'principal' })

    expect(cleared.rows.principal).toEqual([])
    expect(cleared.rows.interestRate).toEqual(state.rows.interestRate)
  })

  it('never gives a row an id used before', () => {
    const cleared = cycleReducer(THREE_LOANS, {
      type: 'clear',
      term: 'principal',
    })
    const again = cycleReducer(cleared, { type: 'add', term: 'interestRate' })
    const used = THREE_LOANS.rows.principal.map(({ id }) => id)

    expect(
      again.rows.interestRate.filter(({ id }) => used.includes(id))
    ).toEqual([])
    expect(new Set(again.rows.interestRate.map(({ id }) => id)).size).toBe(2)
  })
})

describe('cycleRowErrors', () => {
  it.each([
    ['principal', '1', null],
    ['principal', '0.999999', 'min'],
    ['principal', '9999999999999', null],
    ['principal', '10000000000000', 'max'],
    ['principal', '10.123456', null],
    ['principal', '10.1234567', 'decimals'],
    ['principal', '9000000000000.9999', 'precision'],
    ['numberOfRepayments', '1', null],
    ['numberOfRepayments', '0', 'min'],
    ['numberOfRepayments', '32767', null],
    ['numberOfRepayments', '32768', 'max'],
    ['numberOfRepayments', '12.5', 'decimals'],
    ['numberOfRepayments', '12.0', null],
    ['interestRate', '0', null],
    ['interestRate', '-1', 'min'],
    ['interestRate', '0.000001', null],
    ['interestRate', '0.0000001', 'decimals'],
    ['interestRate', '9999999999999', null],
    ['interestRate', '10000000000000', 'max'],
    ['principal', '', 'required'],
  ] as const)('checks a %s default of "%s"', (term, typical, error) => {
    expect(cycleRowErrors(term, row(['', typical, ''])).default).toBe(error)
  })

  it('lets the minimum and the maximum be blank', () => {
    expect(cycleRowErrors('principal', row(['', '100', '']))).toEqual({
      min: null,
      default: null,
      max: null,
    })
  })

  it.each([
    ['principal', '0', 'min'],
    ['numberOfRepayments', '0', 'min'],
    // Fineract would read it as no maximum
    ['interestRate', '0', 'zeroMaximum'],
    ['interestRate', '-1', 'zeroMaximum'],
    ['interestRate', '0.000001', null],
  ] as const)('checks a %s maximum of "%s"', (term, max, error) => {
    const typical = term === 'interestRate' ? '0' : '1'

    expect(cycleRowErrors(term, row(['', typical, max])).max).toBe(error)
  })

  it('takes a minimum rate of 0', () => {
    expect(cycleRowErrors('interestRate', row(['0', '5', ''])).min).toBeNull()
  })

  it.each<[Values, 'min' | 'max' | null, string | null]>([
    [['100', '100', '100'], null, null],
    [['101', '100', ''], 'min', 'aboveDefault'],
    [['', '100', '99'], 'max', 'belowDefault'],
    [['50', '', '40'], 'max', 'belowMinimum'],
    [['50', '', '50'], null, null],
    // Compared as numbers, not as text
    [['9', '10', '100'], null, null],
  ])('holds %j to minimum ≤ default ≤ maximum', (values, value, error) => {
    const { min, max } = cycleRowErrors('principal', row(values))

    expect({ min, max }).toEqual({
      min: null,
      max: null,
      ...(value ? { [value]: error } : {}),
    })
  })

  it('compares nothing with a value that is wrong by itself', () => {
    expect(
      cycleRowErrors('numberOfRepayments', row(['20', '12.5', '10']))
    ).toEqual({ min: null, default: 'decimals', max: 'belowMinimum' })
    expect(
      cycleRowErrors('numberOfRepayments', row(['99999', '12', '10'])).min
    ).toBe('max')
  })
})

describe('firstCycleProblem', () => {
  it('finds none in empty lists or in rows that keep the rules', () => {
    expect(firstCycleProblem(NO_CYCLES)).toBeNull()
    expect(firstCycleProblem(THREE_LOANS)).toBeNull()
  })

  it('says where the first problem is', () => {
    const state = typed({
      principal: [
        ['', '100', ''],
        ['', '200', ''],
      ],
      numberOfRepayments: [
        ['', '12', ''],
        ['', '24', '18'],
      ],
    })

    expect(firstCycleProblem(state)).toEqual({
      term: 'numberOfRepayments',
      position: 2,
      total: 2,
      value: 'max',
      error: 'belowDefault',
    })
  })

  it('takes a later loan with less than an earlier one', () => {
    expect(
      firstCycleProblem(
        typed({
          principal: [
            ['', '300', ''],
            ['', '100', ''],
          ],
        })
      )
    ).toBeNull()
  })

  it('leaves out a list the product does not vary', () => {
    const blankRates = cycleReducer(NO_CYCLES, {
      type: 'add',
      term: 'interestRate',
    })

    expect(firstCycleProblem(blankRates)?.error).toBe('required')
    expect(
      firstCycleProblem(blankRates, cycleTermsFor({ isZeroInterest: true }))
    ).toBeNull()
  })
})

describe('cycleTermsFor', () => {
  it('varies all three for a fixed rate', () => {
    expect(cycleTermsFor({})).toEqual([
      'principal',
      'numberOfRepayments',
      'interestRate',
    ])
  })

  it.each([
    { isZeroInterest: true },
    { isLinkedToFloatingInterestRates: true },
  ])('leaves the interest rate out for %j', product => {
    expect(cycleTermsFor(product)).toEqual(['principal', 'numberOfRepayments'])
  })
})

describe('withLoanCycles', () => {
  // Angular's rows, without the condition and the number this model derives
  const asTyped = (rows: (string | number)[][]) =>
    rows.map(([, , ...values]) => values as Values)
  const state = typed({
    principal: asTyped(angular.typed.principalVariationsForBorrowerCycle),
    numberOfRepayments: asTyped(
      angular.typed.numberOfRepaymentVariationsForBorrowerCycle
    ),
    interestRate: asTyped(angular.typed.interestRateVariationsForBorrowerCycle),
  })

  it('sends what Angular sends for the same rows', () => {
    expect(angular.valid).toBe(true)
    expect(withLoanCycles({ useBorrowerCycle: true }, state)).toEqual({
      useBorrowerCycle: true,
      ...angular.on,
    })
  })

  it('sends Angular’s empty lists while the terms do not vary', () => {
    expect(withLoanCycles({ useBorrowerCycle: false }, state)).toEqual({
      useBorrowerCycle: false,
      ...angular.off,
    })
    expect(withLoanCycles({}, state)).toEqual(angular.off)
  })

  it('sends an empty list for a term the product does not vary', () => {
    const request = withLoanCycles(
      { useBorrowerCycle: true },
      state,
      cycleTermsFor({ isLinkedToFloatingInterestRates: true })
    )

    expect(request.interestRateVariationsForBorrowerCycle).toEqual([])
    expect(request.principalVariationsForBorrowerCycle).toHaveLength(3)
  })

  it('leaves the rest of the product as it was', () => {
    const product = { useBorrowerCycle: true, name: 'JLG' }

    expect(withLoanCycles(product, state).name).toBe('JLG')
    expect(product).toEqual({ useBorrowerCycle: true, name: 'JLG' })
  })
})
