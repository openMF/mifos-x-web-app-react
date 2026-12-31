/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * The id in an address (such as the client or charge in
 * /clients/10/charges/7), or undefined unless it is written in plain digits
 * and a number holds it exactly.
 *
 * Number() also reads "1e1", "0x10", " 10" and "10.0" as numbers, and
 * rounds ids with too many digits, so a page that sent Number(id) could act
 * on another record than the one its address names. A page that gets
 * undefined here sends nothing.
 */
export const routeId = (raw: string | undefined): number | undefined => {
  if (!raw || !/^\d+$/.test(raw)) return undefined
  const id = Number(raw)
  return Number.isSafeInteger(id) ? id : undefined
}
