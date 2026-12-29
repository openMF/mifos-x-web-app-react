/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { Navigate, useParams, useSearchParams } from 'react-router-dom'
import { PRODUCT_TYPE_PARAM, productTypeFromParam } from './productType'
import CreateLoanProducts from './create-loan-products/CreateLoanProducts'
import WorkingCapitalProductFormPage from './working-capital/WorkingCapitalProductFormPage'

/**
 * The create, edit and clone routes are shared by loan and working capital
 * products, like in the Angular web app; `?productType=working-capital` picks
 * the working capital form. Loan products have no edit or clone page here
 * yet, so those routes open the product instead.
 */
const LoanProductFormRoute = ({
  mode,
}: {
  mode: 'create' | 'edit' | 'clone'
}) => {
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const workingCapital =
    productTypeFromParam(searchParams.get(PRODUCT_TYPE_PARAM)) ===
    'working-capital'

  if (workingCapital) return <WorkingCapitalProductFormPage mode={mode} />
  if (mode === 'create') return <CreateLoanProducts />
  return <Navigate to={`/products/loan-products/${id}/general`} replace />
}

export default LoanProductFormRoute
