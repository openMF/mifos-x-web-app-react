/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { GetTaxesComponentsResponse } from '@/fineract-api'

// The OpenAPI response type misses the debit side that Fineract sends back.
export type TaxComponentDetails = GetTaxesComponentsResponse & {
  debitAccountType?: { id?: number; code?: string; value?: string }
  debitAccount?: { id?: number; glCode?: string; name?: string }
}

// Fineract sends a date as [year, month, day]; the date input needs yyyy-MM-dd.
export const toDateInputValue = (value: unknown): string => {
  if (Array.isArray(value)) {
    const [year, month, day] = value
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  }
  return typeof value === 'string' ? value : ''
}
