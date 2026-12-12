/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { GetFloatingRatesResponse } from '@/fineract-api'

/**
 * True when Fineract would accept a differential period on the rate being
 * edited: another rate is an active base lending rate. The rate itself does
 * not count, as in the Angular web app (WEB-103).
 */
export const hasOtherActiveBaseRate = (
  rates: GetFloatingRatesResponse[],
  editedId?: number
) =>
  rates.some(
    rate => rate.isBaseLendingRate && rate.isActive && rate.id !== editedId
  )
