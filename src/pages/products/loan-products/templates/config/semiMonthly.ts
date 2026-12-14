/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * The semi-monthly repayment frequency (FINERACT-1322): two due days a month.
 * Fineract takes the two days only as a pair, only on this frequency, and only
 * with `repaymentEvery: 1`. Ported from the Angular web app's
 * shared/loan/semi-monthly/semi-monthly.ts.
 */

export const SEMI_MONTHLY_FREQUENCY_TYPE = 6

const MIN_FIRST_DAY = 1
/** The first day leaves room for a later second day in every month. */
const MAX_FIRST_DAY = 27
const MIN_SECOND_DAY = 2
const LAST_DAY_OF_MONTH = 31

export const isSemiMonthly = (frequencyType: unknown) =>
  Number(frequencyType) === SEMI_MONTHLY_FREQUENCY_TYPE

const isValidFirstDay = (day: unknown) => {
  const value = Number(day)
  return (
    Number.isInteger(value) && value >= MIN_FIRST_DAY && value <= MAX_FIRST_DAY
  )
}

const dayRange = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index)

export const firstRepaymentDayOptions = () =>
  dayRange(MIN_FIRST_DAY, MAX_FIRST_DAY)

/** The days after the first one; every possible second day until it is set. */
export const secondRepaymentDayOptions = (firstDay: unknown) =>
  dayRange(
    isValidFirstDay(firstDay) ? Number(firstDay) + 1 : MIN_SECOND_DAY,
    LAST_DAY_OF_MONTH
  )

/**
 * The repayment fields as Fineract takes them: `repaymentEvery` is 1 on the
 * semi-monthly frequency, and the two days go only as a pair on it.
 */
export const withRepaymentDays = (
  payload: Record<string, unknown>
): Record<string, unknown> => {
  const {
    firstRepaymentDayOfMonth: first,
    secondRepaymentDayOfMonth: second,
    ...rest
  } = payload
  if (!isSemiMonthly(payload.repaymentFrequencyType)) return rest
  const blank = (day: unknown) =>
    day === null || day === undefined || day === ''
  return blank(first) || blank(second)
    ? { ...rest, repaymentEvery: 1 }
    : {
        ...rest,
        repaymentEvery: 1,
        firstRepaymentDayOfMonth: first,
        secondRepaymentDayOfMonth: second,
      }
}
