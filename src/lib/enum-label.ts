/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * Display text for a Fineract enum option. The generated types have only
 * id and code, but Fineract also returns the display value.
 */
export const enumLabel = (e?: { code?: string }, fallback = '—') =>
  (e as { value?: string } | undefined)?.value ?? e?.code ?? fallback
