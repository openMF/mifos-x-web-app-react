/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/** Why a pay charge amount can't be sent, as the key of its message. */
export type PayChargeAmountError =
  | 'amountRequired'
  | 'amountPositive'
  | 'amountAboveOutstanding'

/**
 * Checks the amount typed on the Pay Charge page. Fineract refuses a payment
 * above what is outstanding, so it is caught here before it is sent.
 */
export const payChargeAmountError = (
  amount: string,
  outstanding?: number
): PayChargeAmountError | null => {
  if (amount.trim() === '') return 'amountRequired'
  const value = Number(amount)
  if (!Number.isFinite(value) || value <= 0) return 'amountPositive'
  if (typeof outstanding === 'number' && value > outstanding)
    return 'amountAboveOutstanding'
  return null
}
