/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * Loan products and working capital products share the Loan Products pages,
 * like in the Angular web app. Their ids come from separate sequences, so the
 * same id can name one of each: `?productType=working-capital` says which one a
 * page shows.
 */
export const PRODUCT_TYPE_PARAM = 'productType'

export const PRODUCT_TYPES = ['loan', 'working-capital'] as const

export type ProductType = (typeof PRODUCT_TYPES)[number]

/** Only an explicit `working-capital` selects it; missing or unknown is a loan product. */
export const productTypeFromParam = (
  value: string | null | undefined
): ProductType => (value === 'working-capital' ? 'working-capital' : 'loan')

/** The application table data tables are registered against, per product type. */
export const APP_TABLE: Record<ProductType, string> = {
  loan: 'm_product_loan',
  'working-capital': 'm_wc_loan_product',
}

/** The query string a page link adds; loan products keep their plain URLs. */
export const productTypeQuery = (type: ProductType) =>
  type === 'working-capital' ? `?${PRODUCT_TYPE_PARAM}=working-capital` : ''
