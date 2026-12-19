/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

// The Radix select does not open in jsdom, so a native select stands in for it.
export const MockAppSelect = ({
  selectLabel,
  selectValue,
  selectOnChange,
  selectOptions,
}: {
  selectLabel: string
  selectValue: string
  selectOnChange: (value: string) => void
  selectOptions: { id: number | string; name: string }[]
}) => (
  <select
    aria-label={selectLabel}
    value={selectValue}
    onChange={e => selectOnChange(e.target.value)}
  >
    <option value="" />
    {selectOptions.map(option => (
      <option key={option.id} value={option.id.toString()}>
        {option.name}
      </option>
    ))}
  </select>
)
