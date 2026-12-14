/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { PostLoanProductsRequest } from '@/fineract-api'
import {
  withAllocations,
  type AllocationState,
} from '../../shared-steps/payment-allocation/allocationModel'
import type { LoanProductPayload } from './payload'

/** The locale and date format the create request is written in, as in Classic. */
const REQUEST_LOCALE = 'en'
const REQUEST_DATE_FORMAT = 'dd MMMM yyyy'

export interface SharedStepValues {
  /** The Payment Allocation step's state. */
  allocations: AllocationState
  /** What the Accounting step set: the accounting rule and its GL accounts. */
  accounting: PostLoanProductsRequest
}

/**
 * The `POST /loanproducts` request: the template's fields plus what the shared
 * steps collected. The accounting step's rule replaces the template's, and the
 * allocations go only with the advanced payment allocation strategy.
 */
export const toCreateRequest = (
  payload: LoanProductPayload,
  { allocations, accounting }: SharedStepValues
): PostLoanProductsRequest =>
  withAllocations(
    {
      ...(payload as PostLoanProductsRequest),
      ...accounting,
      locale: REQUEST_LOCALE,
      dateFormat: REQUEST_DATE_FORMAT,
    },
    allocations
  )
