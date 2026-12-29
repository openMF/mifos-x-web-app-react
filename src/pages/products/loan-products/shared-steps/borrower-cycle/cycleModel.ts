/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { PostLoanProductsRequest } from '@/fineract-api'
import {
  decimalPattern,
  FINERACT_AMOUNT_MAX,
  FINERACT_SMALLINT_MAX,
  holdsExactly,
} from '../../numberRules'

/**
 * Loan terms that vary by loan cycle: what a borrower's second and later loans
 * of the product start from. Pure functions only, so the classic form and the
 * template wizard share the rules and the payload.
 *
 * A row's place in its list says which loan it is for, and the last row also
 * covers every later loan. Fineract takes no other order: numbers from 1 with
 * the "equal" condition, then a "greater than" row that repeats the last one.
 */

/**
 * The loan a list's first row is for. Fineract's cycle number counts the loans
 * of the product the borrower already had (LoanAccountDataReadServiceImpl
 * .retriveLoanCounter), so cycle 1 is their second loan. Their first loan has
 * no cycle, and takes the product's normal terms.
 */
export const FIRST_CYCLE_LOAN = 2

/** The terms that can vary, in the order they show. */
export const CYCLE_TERMS = [
  'principal',
  'numberOfRepayments',
  'interestRate',
] as const
export type CycleTerm = (typeof CYCLE_TERMS)[number]

export const CYCLE_VALUES = ['min', 'default', 'max'] as const
export type CycleValue = (typeof CYCLE_VALUES)[number]

/** One loan's values, as typed; `id` keeps a row's inputs its own. */
export type CycleRow = { id: number } & Record<CycleValue, string>

export interface CycleState {
  rows: Record<CycleTerm, CycleRow[]>
  /** The id the next row gets; never used twice. */
  nextId: number
}

export const NO_CYCLES: CycleState = {
  rows: { principal: [], numberOfRepayments: [], interestRate: [] },
  nextId: 1,
}

/**
 * The fewest rows a list with any has: Fineract wants one "equal" row and one
 * "greater than" row at least.
 */
export const MIN_CYCLE_ROWS = 2

export type CycleAction =
  | { type: 'add'; term: CycleTerm }
  | { type: 'remove'; term: CycleTerm; id: number }
  | { type: 'clear'; term: CycleTerm }
  | {
      type: 'change'
      term: CycleTerm
      id: number
      value: CycleValue
      text: string
    }

export const cycleReducer = (
  state: CycleState,
  action: CycleAction
): CycleState => {
  const { term } = action
  const rows = state.rows[term]
  const withRows = (next: CycleRow[], nextId = state.nextId): CycleState => ({
    rows: { ...state.rows, [term]: next },
    nextId,
  })

  switch (action.type) {
    case 'add': {
      // The first two come together, as one alone is refused
      const count = rows.length === 0 ? MIN_CYCLE_ROWS : 1
      const added = Array.from({ length: count }, (_, index) => ({
        id: state.nextId + index,
        min: '',
        default: '',
        max: '',
      }))
      return withRows([...rows, ...added], state.nextId + count)
    }
    case 'remove':
      return rows.length > MIN_CYCLE_ROWS
        ? withRows(rows.filter(row => row.id !== action.id))
        : state
    case 'clear':
      return withRows([])
    case 'change':
      return withRows(
        rows.map(row =>
          row.id === action.id ? { ...row, [action.value]: action.text } : row
        )
      )
  }
}

/**
 * What each term's values are held to. Fineract itself takes a fraction of a
 * repayment on the product, then fails on every loan made from it
 * (LoanProductDataValidator.validateMinMaxConstraints).
 */
export const CYCLE_LIMITS: Readonly<
  Record<CycleTerm, { min: number; max: number; decimals: number }>
> = {
  principal: { min: 1, max: FINERACT_AMOUNT_MAX, decimals: 6 },
  numberOfRepayments: { min: 1, max: FINERACT_SMALLINT_MAX, decimals: 0 },
  interestRate: { min: 0, max: FINERACT_AMOUNT_MAX, decimals: 6 },
}

export type CycleError =
  | 'required'
  | 'min'
  | 'max'
  | 'zeroMaximum'
  | 'decimals'
  | 'precision'
  | 'aboveDefault'
  | 'belowDefault'
  | 'belowMinimum'

/** What is wrong with a value by itself. */
const valueError = (
  term: CycleTerm,
  value: CycleValue,
  text: string
): CycleError | null => {
  if (text === '') return value === 'default' ? 'required' : null
  const { min, max, decimals } = CYCLE_LIMITS[term]
  const number = Number(text)
  // Fineract reads a maximum of 0 as no maximum
  if (value === 'max' && min === 0 && number <= 0) return 'zeroMaximum'
  if (number < min) return 'min'
  if (number > max) return 'max'
  if (!holdsExactly(text)) return 'precision'
  return decimalPattern(decimals).test(String(number)) ? null : 'decimals'
}

/**
 * The first rule each value of a row breaks: its own, then minimum ≤ default ≤
 * maximum. A value is only compared with one that passed its own rules.
 */
export const cycleRowErrors = (
  term: CycleTerm,
  row: CycleRow
): Record<CycleValue, CycleError | null> => {
  const errors = {
    min: valueError(term, 'min', row.min),
    default: valueError(term, 'default', row.default),
    max: valueError(term, 'max', row.max),
  }
  const number = (value: CycleValue) =>
    row[value] === '' || errors[value] ? null : Number(row[value])
  const min = number('min')
  const typical = number('default')
  const max = number('max')

  if (typical !== null) {
    if (min !== null && min > typical) errors.min = 'aboveDefault'
    if (max !== null && max < typical) errors.max = 'belowDefault'
  } else if (min !== null && max !== null && max < min) {
    errors.max = 'belowMinimum'
  }
  return errors
}

/** The terms a product can vary: not the rate of one that has no fixed rate. */
export const cycleTermsFor = (product: {
  isZeroInterest?: boolean
  isLinkedToFloatingInterestRates?: boolean
}): readonly CycleTerm[] =>
  product.isZeroInterest || product.isLinkedToFloatingInterestRates
    ? CYCLE_TERMS.filter(term => term !== 'interestRate')
    : CYCLE_TERMS

export interface CycleProblem {
  term: CycleTerm
  /** The row's place in its list, from 1, and how many rows the list has. */
  position: number
  total: number
  value: CycleValue
  error: CycleError
}

/** The first value, in reading order, that would stop the product. */
export const firstCycleProblem = (
  state: CycleState,
  terms: readonly CycleTerm[] = CYCLE_TERMS
): CycleProblem | null => {
  for (const term of terms) {
    const rows = state.rows[term]
    for (const [index, row] of rows.entries()) {
      const errors = cycleRowErrors(term, row)
      for (const value of CYCLE_VALUES) {
        const error = errors[value]
        if (error) {
          return {
            term,
            position: index + 1,
            total: rows.length,
            value,
            error,
          }
        }
      }
    }
  }
  return null
}

/** Fineract's LoanProductValueConditionType ids. */
const EQUAL = 2
const GREATER_THAN = 3

/** One row as Fineract takes it; the generated client has it as a number. */
export interface LoanCycleVariation {
  valueConditionType: number
  borrowerCycleNumber: number
  defaultValue: number
  minValue?: number
  maxValue?: number
}

/**
 * A list as Fineract takes it. The values go as numbers: Fineract reads a text
 * one with the row's own locale, which it has none of. A blank limit is left
 * out.
 */
const toVariations = (rows: readonly CycleRow[]): LoanCycleVariation[] =>
  rows.map((row, index) => {
    const last = index === rows.length - 1
    return {
      valueConditionType: last ? GREATER_THAN : EQUAL,
      // Every loan after the previous row's, whose number it repeats
      borrowerCycleNumber: last ? index : index + 1,
      defaultValue: Number(row.default),
      ...(row.min === '' ? {} : { minValue: Number(row.min) }),
      ...(row.max === '' ? {} : { maxValue: Number(row.max) }),
    }
  })

/**
 * The product to submit. The lists hold the rows only while the terms vary by
 * loan cycle, and only for `terms`; otherwise they go empty, as Angular sends
 * them.
 */
export const withLoanCycles = (
  product: PostLoanProductsRequest,
  state: CycleState,
  terms: readonly CycleTerm[] = CYCLE_TERMS
): PostLoanProductsRequest => {
  const variations = (term: CycleTerm) =>
    product.useBorrowerCycle && terms.includes(term)
      ? toVariations(state.rows[term])
      : []
  const lists = {
    principalVariationsForBorrowerCycle: variations('principal'),
    numberOfRepaymentVariationsForBorrowerCycle:
      variations('numberOfRepayments'),
    interestRateVariationsForBorrowerCycle: variations('interestRate'),
  }
  return { ...product, ...(lists as unknown as PostLoanProductsRequest) }
}
