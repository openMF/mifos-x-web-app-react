/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/** A number's text in one form: its digits without outer zeros, and their power of ten. */
const canonical = (text: string) => {
  const [, sign, whole = '', fraction = '', exponent = '0'] =
    /^([+-]?)(\d*)\.?(\d*)(?:e([+-]?\d+))?$/i.exec(text) ?? []
  const digits = (whole + fraction).replace(/^0+/, '')
  const significant = digits.replace(/0+$/, '')
  if (significant === '') return '0'
  const power =
    Number(exponent) - fraction.length + digits.length - significant.length
  return `${sign === '-' ? '-' : ''}${significant}e${power}`
}

/**
 * Whether a number keeps every digit of the text it was typed as. Past about
 * 15 digits it may not: 9000000000000.9999 becomes 9000000000001, and the
 * request would carry that instead.
 */
export const holdsExactly = (text: string) =>
  canonical(String(Number(text))) === canonical(text)

/** Classic's decimal pattern: digits, then up to `decimals` places. */
export const decimalPattern = (decimals: number) =>
  decimals === 0 ? /^\d+$/ : new RegExp(`^\\d+([.,]\\d{1,${decimals}})?$`)

/**
 * The largest whole number Fineract stores in a SMALLINT column: the number
 * of repayments, how often they fall, the recalculation intervals and the
 * days overdue before NPA. A larger one passes Fineract's checks but fails
 * when the product is saved. Grace periods are below the number of
 * repayments, so they stay within it too.
 */
export const FINERACT_SMALLINT_MAX = 32_767

/**
 * The largest whole part of an amount in a DECIMAL(19, 6) column: the arrears
 * tolerance, the outstanding balance cap and the loan cycle variations.
 */
export const FINERACT_AMOUNT_MAX = 9_999_999_999_999
