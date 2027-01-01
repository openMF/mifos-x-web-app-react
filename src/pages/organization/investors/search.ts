/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { ExternalAssetOwnerSearchRequest, SortOrder } from '@/fineract-api'

/** What the user typed in the form. Dates are the yyyy-MM-dd of a date input. */
export type InvestorFilters = {
  text: string
  effectiveFrom: string
  effectiveTo: string
  settlementFrom: string
  settlementTo: string
}

export const emptyFilters: InvestorFilters = {
  text: '',
  effectiveFrom: '',
  effectiveTo: '',
  settlementFrom: '',
  settlementTo: '',
}

export const PAGE_SIZES = [50, 100, 200]

/**
 * Newest settlement first, which is also Fineract's default. The id settles
 * ties: transfers often share a settlement date, and without a fixed order a
 * row can repeat or go missing between pages.
 */
export const SEARCH_SORTS: SortOrder[] = [
  { property: 'settlementDate', direction: 'DESC' },
  { property: 'id', direction: 'DESC' },
]

/**
 * The last date Fineract reads: it answers 400 to a year past 9999, while a
 * date input can hold years up to 275760. The inputs are capped here so the
 * browser refuses to submit a later date instead of the search failing.
 */
export const MAX_DATE = '9999-12-31'

/**
 * Builds the `request` part of POST /external-asset-owners/search. Blank
 * values are left out. Fineract applies submittedFromDate and submittedToDate
 * to the transfer's settlement date, and ignores a field it does not know, so
 * the settlement filters must use those names.
 */
export const buildSearchRequest = (
  filters: InvestorFilters
): ExternalAssetOwnerSearchRequest => {
  const request: ExternalAssetOwnerSearchRequest = {}
  const text = filters.text.trim()
  if (text) request.text = text
  if (filters.effectiveFrom) request.effectiveFromDate = filters.effectiveFrom
  if (filters.effectiveTo) request.effectiveToDate = filters.effectiveTo
  if (filters.settlementFrom) request.submittedFromDate = filters.settlementFrom
  if (filters.settlementTo) request.submittedToDate = filters.settlementTo
  return request
}

export type InvalidRange = 'effective' | 'settlement'

/** Every range that ends before it starts, so one submit shows all of them. */
export const validateFilters = (filters: InvestorFilters): InvalidRange[] => {
  const invalid: InvalidRange[] = []
  if (
    filters.effectiveFrom &&
    filters.effectiveTo &&
    filters.effectiveFrom > filters.effectiveTo
  ) {
    invalid.push('effective')
  }
  if (
    filters.settlementFrom &&
    filters.settlementTo &&
    filters.settlementFrom > filters.settlementTo
  ) {
    invalid.push('settlement')
  }
  return invalid
}
