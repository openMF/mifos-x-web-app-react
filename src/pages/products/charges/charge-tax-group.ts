/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { ChargeData, ChargeRequest } from '@/fineract-api'

// The generated TaxGroupData has no id or name, but Fineract sends both.
export type ChargeTaxGroup = { id?: number; name?: string }

// The generated ChargeRequest has no taxGroupId; null clears the tax group on update.
export type ChargeRequestWithTaxGroup = ChargeRequest & {
  taxGroupId?: number | null
}

export const taxGroupSelectOptions = (template?: ChargeData | null) =>
  ((template?.taxGroupOptions ?? []) as ChargeTaxGroup[])
    .filter(group => group.id !== undefined)
    .map(group => ({ id: String(group.id), name: group.name ?? '' }))
