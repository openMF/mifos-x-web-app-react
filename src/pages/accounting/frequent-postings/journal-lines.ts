/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/** One debit or credit line of the journal entry. */
export interface EntryLine {
  /** Keeps each line's fields in place when an earlier line is removed. */
  key: number
  glAccountId: string
  amount: string
}

let nextKey = 0

export const newEntryLine = (glAccountId = ''): EntryLine => ({
  key: nextKey++,
  glAccountId,
  amount: '',
})

/**
 * The amount as a number, or NaN unless the whole text is a plain decimal
 * such as 40, 40.50, .5 or 40. (trailing point). parseFloat alone would read
 * 40,50 as 40 and post a different amount from the one typed.
 */
export const parseAmount = (value: string) =>
  /^(\d+(\.\d*)?|\.\d+)$/.test(value.trim()) ? Number(value.trim()) : NaN
