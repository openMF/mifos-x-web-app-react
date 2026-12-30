/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { GroupSummaryRow } from '@/pages/groups/types'

/**
 * Counts from the GroupSummaryCounts report run with genericResultSet false,
 * which returns a plain list of rows. The column names are lower case on
 * PostgreSQL and camel case on MySQL, so they are all read in lower case.
 */
export function readGroupSummary(data: unknown): GroupSummaryRow {
  const row = Array.isArray(data) ? data[0] : undefined
  if (!row || typeof row !== 'object') return {}
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key.toLowerCase(), value])
  ) as GroupSummaryRow
}
