/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { AccountChargesRequest } from '@/fineract-api'

type EnumOption = { id?: number; code?: string; value?: string }

type Currency = { code?: string; displaySymbol?: string }

/** A charge the account can use, or one the product already has */
type ChargeData = {
  name?: string
  amount?: number
  currency?: Currency
  chargeTimeType?: EnumOption
  chargeCalculationType?: EnumOption
}

/**
 * GET /accounts/share/template with a productId. The spec types none of the
 * product's data, so the fields used here are described by hand.
 */
export type SharesAccountProductTemplate = {
  currency?: Currency
  /** The product's own charges, identified by chargeId */
  charges?: (ChargeData & { chargeId: number })[]
  /** Every charge that can be added, identified by id */
  chargeOptions?: (ChargeData & { id: number })[]
}

/** A charge added to the application */
export type SharesAccountCharge = {
  chargeId: number
  name?: string
  calculationType?: string
  timeType?: string
  amount?: number
}

export const toAccountCharge = (
  chargeId: number,
  charge: ChargeData
): SharesAccountCharge => ({
  chargeId,
  name: charge.name,
  calculationType: charge.chargeCalculationType?.value,
  timeType: charge.chargeTimeType?.value,
  amount: charge.amount,
})

/** The charges a new account starts with, like in the Angular web app */
export const productCharges = (
  template: SharesAccountProductTemplate
): SharesAccountCharge[] =>
  (template.charges ?? []).map(charge =>
    toAccountCharge(charge.chargeId, charge)
  )

export const toChargesRequest = (
  charges: SharesAccountCharge[]
): AccountChargesRequest[] =>
  charges.map(({ chargeId, amount }) => ({ chargeId, amount }))
