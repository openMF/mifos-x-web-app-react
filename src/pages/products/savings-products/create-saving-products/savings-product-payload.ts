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
    // A stored 0 means no multiple, which the form shows as unset.
    inMultiplesOf:
      (product.currency as { inMultiplesOf?: number } | undefined)
        ?.inMultiplesOf || undefined,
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

/** The None accounting rule, the only one a product can switch to without GL account mappings. */
const ACCOUNTING_RULE_NONE = 1

/**
 * Whether saving this accounting rule would be rejected because the form has no GL account fields.
 * When the rule changes, Fineract validates the update like a new product and requires the GL
 * account mappings for Cash and both Accrual rules; switching to None needs none.
 */
export const accountingRuleChangeNeedsMappings = (
  currentRule: number | undefined,
  nextRule: number | undefined
) =>
  nextRule !== undefined &&
  nextRule !== currentRule &&
  nextRule !== ACCOUNTING_RULE_NONE

/**
 * The body of PUT /savingsproducts/{id}. Fineract keeps the stored value of a field the request
 * leaves out, so a currency multiple the user cleared is sent as 0, which Fineract accepts
 * and the form reads back as unset.
 */
export const toSavingsProductUpdateRequest = (
  form: PostSavingsProductsRequest,
  savedInMultiplesOf: number | undefined
) =>
  toSavingsProductRequest(
    form.inMultiplesOf === undefined && savedInMultiplesOf !== undefined
      ? { ...form, inMultiplesOf: 0 }
      : form
  )

/**
 * Required fields that the edit form's inputs clear to undefined. An undefined field is left out
 * of the PUT, and Fineract would keep the stored value, so a cleared field must stop the save.
 * 0 is a valid value for both.
 */
export const validateSavingsProductCurrency = (
  form: PostSavingsProductsRequest
) =>
  form.digitsAfterDecimal === undefined ? 'Decimal Places is required.' : null

export const validateSavingsProductTerms = (
  form: PostSavingsProductsRequest
) =>
  form.nominalAnnualInterestRate === undefined
    ? 'Nominal Annual Interest is required.'
    : null
