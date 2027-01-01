/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * Whether Fineract held a command for maker-checker approval instead of
 * running it. It still answers 200, so only this flag tells the two apart; a
 * commandId alone is not enough, as some normal saves return one.
 */
export const isHeldForApproval = (
  data: unknown
): data is { commandId?: number; rollbackTransaction: true } =>
  (data as { rollbackTransaction?: boolean } | null | undefined)
    ?.rollbackTransaction === true
