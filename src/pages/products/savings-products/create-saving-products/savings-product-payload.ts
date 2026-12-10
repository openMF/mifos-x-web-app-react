/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type {
  GetSavingsProductsProductIdResponse,
  PostSavingsProductsRequest,
} from '@/fineract-api'

/**
 * The body of POST /savingsproducts. The generated type makes `charges` a Set,
 * which JSON.stringify writes as {}; Fineract reads it as an array.
 */
export const toSavingsProductRequest = (form: PostSavingsProductsRequest) =>
  ({
    ...form,
    charges: form.charges && Array.from(form.charges),
  }) as unknown as PostSavingsProductsRequest

/**
 * The form values of an existing product, for the edit page. Only the fields the
 * product form manages are filled in; PUT /savingsproducts/{id} leaves the others as they are.
 * GET returns enums and the accounting rule as objects and charges as charge objects,
 * where the request takes their ids.
 */
export const toSavingsProductForm = (
  product: GetSavingsProductsProductIdResponse
): PostSavingsProductsRequest => {
  const charges = Array.from(
    (product.charges ?? []) as Iterable<number | { id?: number }>
  )
    .map(charge => (typeof charge === 'number' ? charge : charge.id))
    .filter((id): id is number => id !== undefined)

  return {
    locale: 'en',
    name: product.name,
    shortName: product.shortName,
    description: product.description,
    currencyCode: product.currency?.code,
    digitsAfterDecimal: product.currency?.decimalPlaces,
    // Fineract returns inMultiplesOf with the currency; the generated type leaves it out.
    inMultiplesOf: (product.currency as { inMultiplesOf?: number } | undefined)
      ?.inMultiplesOf,
    nominalAnnualInterestRate: product.nominalAnnualInterestRate,
    interestCompoundingPeriodType: product.interestCompoundingPeriodType?.id,
    interestPostingPeriodType: product.interestPostingPeriodType?.id,
    interestCalculationType: product.interestCalculationType?.id,
    interestCalculationDaysInYearType:
      product.interestCalculationDaysInYearType?.id,
    accountingRule: product.accountingRule?.id,
    charges: new Set(charges.map(id => ({ id }))),
  }
}
