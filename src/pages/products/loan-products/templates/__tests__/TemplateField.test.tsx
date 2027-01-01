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

const downPayment: TemplateFieldConfig = {
  key: 'enableDownPayment',
  type: 'checkbox',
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

  it('keeps a number as typed when a number would lose digits', () => {
    const onChange = vi.fn()
    render(
      <TemplateField
        field={principal}
        value=""
        onChange={onChange}
        label="Principal"
      />
    )

    fireEvent.change(screen.getByRole('spinbutton'), {
      target: { value: '9000000000000.9999' },
    })

    expect(onChange.mock.calls).toEqual([['9000000000000.9999']])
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

  it('offers an empty option ("None") and keeps it as ""', async () => {
    const onChange = vi.fn()
    const bucket: TemplateFieldConfig = {
      key: 'delinquencyBucketId',
      type: 'select',
      optionsFrom: 'delinquencyBucketOptions',
    }
    render(
      <TemplateField
        field={bucket}
        value={3}
        onChange={onChange}
        label="Bucket"
        options={['', 3]}
        optionLabel={value => (value === '' ? 'None' : `Bucket ${value}`)}
      />
    )
    const select = screen.getByRole('combobox', { name: 'Bucket' })
    expect(select.textContent).toBe('Bucket 3')

    fireEvent.pointerDown(select, { button: 0, pointerType: 'mouse' })
    fireEvent.click(await screen.findByRole('option', { name: 'None' }))

    expect(onChange).toHaveBeenCalledWith('')
  })

  it('shows an unset value as the empty option', () => {
    render(
      <TemplateField
        field={{ key: 'delinquencyBucketId', type: 'select' }}
        value={null}
        onChange={vi.fn()}
        label="Bucket"
        options={['', 3]}
        optionLabel={value => (value === '' ? 'None' : `Bucket ${value}`)}
      />
    )

    expect(screen.getByRole('combobox', { name: 'Bucket' }).textContent).toBe(
      'None'
    )
  })

  it.each<[string, TemplateFieldConfig, string]>([
    ['a field with no decimal limit', principal, 'any'],
    ['a field with decimal places', { ...principal, decimals: 6 }, 'any'],
    ['a whole-number field', { ...principal, decimals: 0 }, '1'],
  ])('gives %s its step', (_case, field, step) => {
    render(
      <TemplateField
        field={field}
        value={20.5}
        onChange={vi.fn()}
        label="Value"
      />
    )

    expect(screen.getByRole('spinbutton').getAttribute('step')).toBe(step)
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

  it('keeps a checkbox as true or false, named by its label', () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <TemplateField
        field={downPayment}
        value={false}
        onChange={onChange}
        label="Enable down payment"
        hint="Paid upfront"
      />
    )
    const box = screen.getByRole('checkbox', { name: 'Enable down payment' })

    expect(box.getAttribute('aria-checked')).toBe('false')
    expect(box.getAttribute('aria-describedby')).toBe(
      screen.getByText('Paid upfront').id
    )
    fireEvent.click(box)
    rerender(
      <TemplateField
        field={downPayment}
        value
        onChange={onChange}
        label="Enable down payment"
      />
    )
    expect(box.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByText('Enable down payment'))

    expect(onChange.mock.calls).toEqual([[true], [false]])
  })
})
