/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { Navigate, useParams, useSearchParams } from 'react-router-dom'

import { PRODUCT_TYPE_PARAM, productTypeFromParam } from './productType'
import ViewLoanProducts from './ViewLoanProducts'
import ViewWorkingCapitalProduct from './working-capital/ViewWorkingCapitalProduct'

/**
 * The product view routes are shared by loan and working capital products,
 * like in the Angular web app; `?productType=working-capital` picks the
 * working capital view. Loan products have no data table tabs here yet, so
 * a loan product's data table URL opens its General tab.
 */
const LoanProductViewRoute = () => {
  const { id, datatableName } = useParams()
  const [searchParams] = useSearchParams()

  if (
    productTypeFromParam(searchParams.get(PRODUCT_TYPE_PARAM)) ===
    'working-capital'
  ) {
    return <ViewWorkingCapitalProduct />
  }
  if (datatableName) {
    return <Navigate to={`/products/loan-products/${id}/general`} replace />
  }
  return <ViewLoanProducts />
}

export default LoanProductViewRoute
