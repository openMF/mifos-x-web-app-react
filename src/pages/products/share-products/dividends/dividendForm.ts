/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { DividendProduct } from './dividendsApi'

export type DividendForm = {
  startDate: string
  endDate: string
  amount: string
}

export type DividendFormError =
  | 'required'
  | 'endAfterStart'
  | 'endInFuture'
  | 'amount'
  | 'decimals'
  | 'multiples'

export type DividendFormErrors = Partial<
  Record<keyof DividendForm, DividendFormError>
>

/** Fineract keeps the amount as DECIMAL(19,6) */
const AMOUNT = /^\d{1,13}(?:\.(\d+))?$/

const amountError = (
  amount: string,
  currency: DividendProduct['currency']
): DividendFormError | undefined => {
  if (!amount) return 'required'
  const match = AMOUNT.exec(amount)
  if (!match || Number(amount) <= 0) return 'amount'
  const decimals = currency?.decimalPlaces
  // Fineract drops the extra decimals without saying so
  if (decimals !== undefined && (match[1]?.length ?? 0) > decimals)
    return 'decimals'
  const multiple = currency?.inMultiplesOf
  // As in Fineract, multiples only count for a currency without decimals
  if (decimals === 0 && multiple && Number(amount) % multiple !== 0)
    return 'multiples'
  return undefined
}

/** `today` is the business date; dates are yyyy-MM-dd, so they compare as text */
export const validateDividend = (
  { startDate, endDate, amount }: DividendForm,
  currency: DividendProduct['currency'],
  today: string
): DividendFormErrors => {
  const errors: DividendFormErrors = {}
  if (!startDate) errors.startDate = 'required'
  if (!endDate) errors.endDate = 'required'
  // Shares earn per day held, so a period of one date pays nothing
  else if (startDate && endDate <= startDate) errors.endDate = 'endAfterStart'
  else if (endDate > today) errors.endDate = 'endInFuture'
  const error = amountError(amount.trim(), currency)
  if (error) errors.amount = error
  return errors
}
