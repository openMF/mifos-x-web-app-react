/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

export interface DropdownOption {
  label: string
  path?: string
  disabled?: boolean
  onClick?: () => void
  children?: DropdownOption[]
  /** The Fineract permission the option needs; it is hidden without it. */
  permission?: string
}

/**
 * The options the user may use: those whose permission they lack are dropped,
 * and so is a submenu left with nothing in it, rather than shown empty.
 */
export const filterOptionsByPermission = (
  options: DropdownOption[],
  can: (permission?: string) => boolean
): DropdownOption[] =>
  options.flatMap(option => {
    if (!can(option.permission)) return []
    if (!option.children) return [option]

    const children = filterOptionsByPermission(option.children, can)
    return children.length ? [{ ...option, children }] : []
  })
