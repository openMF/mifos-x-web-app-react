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
