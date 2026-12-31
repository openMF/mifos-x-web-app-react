/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * Whether Fineract queued the command for a checker instead of running it.
 *
 * With maker checker on for a command, Fineract answers 200 with the
 * command's id (and `rollbackTransaction: true`) but no resource id, and
 * nothing changes until a checker approves it in the Checker Inbox.
 */
export const isPendingApproval = (response: unknown) => {
  if (!response || typeof response !== 'object') return false
  const { resourceId, commandId, rollbackTransaction } = response as {
    resourceId?: unknown
    commandId?: unknown
    rollbackTransaction?: unknown
  }
  return (
    rollbackTransaction === true || (commandId != null && resourceId == null)
  )
}
