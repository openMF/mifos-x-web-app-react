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
