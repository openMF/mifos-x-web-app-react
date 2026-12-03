/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * Statuses Fineract sends with closed: false that still belong with the
 * closed accounts, as in the Angular web app's accounts filter.
 */
const CLOSED_STATUS_CODES = new Set([
  'loanStatusType.rejected',
  'loanStatusType.withdrawn.by.client',
  'savingsAccountStatusType.rejected',
  'savingsAccountStatusType.withdrawn.by.applicant',
  'savingsAccountStatusType.pre.mature.closure',
  'shareAccountStatusType.rejected',
])

/** Whether a loan, savings or share account goes in the closed accounts list. */
export const isClosedAccount = (status?: { closed?: boolean; code?: string }) =>
  !!status?.closed || CLOSED_STATUS_CODES.has(status?.code ?? '')
