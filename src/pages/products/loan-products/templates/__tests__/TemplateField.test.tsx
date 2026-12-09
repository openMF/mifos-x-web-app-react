/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { TemplateField as TemplateFieldConfig } from '../config/steps'
import TemplateField from '../wizard/TemplateField'

const principal: TemplateFieldConfig = {
  key: 'principal',
  type: 'number',
  required: true,
  min: 1,
}

const frequency: TemplateFieldConfig = {
  key: 'repaymentFrequencyType',
  type: 'select',
  options: [0, 1, 6, 2],
}

describe('TemplateField', () => {
  afterEach(() => {
    cleanup()
  })

  it('keeps a number as a number, and an emptied one as ""', () => {
    const onChange = vi.fn()
    render(
      <TemplateField
        field={principal}
        value={100}
        onChange={onChange}
        label="Principal"
      />
    )
    const input = screen.getByRole('spinbutton')

    fireEvent.change(input, { target: { value: '2500.5' } })
    fireEvent.change(input, { target: { value: '' } })

    expect(onChange.mock.calls).toEqual([[2500.5], ['']])
  })

  it('keeps the option’s own value, not its text', async () => {
    const onChange = vi.fn()
    render(
      <TemplateField
        field={frequency}
        value={2}
        onChange={onChange}
        label="Repaid every"
        options={frequency.options}
        optionLabel={value => `Option ${value}`}
      />
    )

    fireEvent.pointerDown(
      screen.getByRole('combobox', { name: 'Repaid every' }),
      {
        button: 0,
        pointerType: 'mouse',
      }
    )
    fireEvent.click(await screen.findByRole('option', { name: 'Option 6' }))

    expect(onChange).toHaveBeenCalledWith(6)
  })

  it('marks a required field, keeping the mark out of its name', () => {
    render(
      <TemplateField
        field={principal}
        value=""
        onChange={vi.fn()}
        label="Principal"
      />
    )

    expect(screen.getByText('*').getAttribute('aria-hidden')).toBe('true')
    expect(screen.getByRole('spinbutton').getAttribute('aria-required')).toBe(
      'true'
    )
  })

  it('disables a locked field and tells why', () => {
    render(
      <TemplateField
        field={principal}
        value={1}
        onChange={vi.fn()}
        label="Repaid every"
        hint="Always every 1"
        locked
      />
    )
    const input = screen.getByRole('spinbutton') as HTMLInputElement

    expect(input.disabled).toBe(true)
    expect(input.getAttribute('aria-describedby')).toBe(
      screen.getByText('Always every 1').id
    )
  })
})
