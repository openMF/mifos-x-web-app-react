/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import AppSelect from '../AppSelect'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

afterEach(() => {
  cleanup()
})

describe('AppSelect', () => {
  it('ignores options with empty-string ids without throwing', () => {
    expect(() =>
      render(
        <AppSelect
          selectLabel="Maker"
          selectPlaceholder="Any"
          selectValue="any"
          selectOnChange={vi.fn()}
          selectClassname="w-full"
          selectOptions={[
            { id: 'any', name: 'Any' },
            { id: '', name: '' },
            { id: '', name: '' },
          ]}
        />
      )
    ).not.toThrow()

    expect(screen.getByText('Maker')).toBeTruthy()
  })

  it('keeps valid options with numeric id 0', () => {
    render(
      <AppSelect
        selectLabel="Status"
        selectPlaceholder="Any"
        selectValue="0"
        selectOnChange={vi.fn()}
        selectClassname="w-full"
        selectOptions={[
          { id: '', name: '' },
          { id: 0, name: 'Invalid' },
        ]}
      />
    )

    expect(screen.getByText('Invalid')).toBeTruthy()
  })

  it('filters out options with whitespace-only ids', () => {
    render(
      <AppSelect
        selectLabel="Action"
        selectPlaceholder="Any"
        selectValue="   "
        selectOnChange={vi.fn()}
        selectClassname="w-full"
        selectOptions={[
          { id: '   ', name: 'Whitespace' },
          { id: 'CREATE', name: 'CREATE' },
        ]}
      />
    )

    expect(screen.queryByText('Whitespace')).toBeNull()
    expect(screen.getByText('Action')).toBeTruthy()
  })
})
