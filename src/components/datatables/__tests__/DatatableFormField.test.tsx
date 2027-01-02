/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import {
  ResultsetColumnHeaderDataColumnDisplayTypeEnum as DisplayType,
  ResultsetColumnHeaderDataColumnTypeEnum as ColumnType,
  type ResultsetColumnHeaderData,
} from '@/fineract-api'

vi.mock('@/components/custom/json/JsonFieldEditor', () => ({
  default: ({
    id,
    label,
    value,
    required,
    disabled,
    onChange,
    onValidityChange,
  }: {
    id?: string
    label: string
    value: string
    required?: boolean
    disabled?: boolean
    onChange: (value: string) => void
    onValidityChange?: (valid: boolean) => void
  }) => (
    <div data-testid="json-editor">
      <label htmlFor={id}>
        {label}
        {required ? ' *' : ''}
      </label>
      <textarea
        id={id}
        value={value}
        disabled={disabled}
        required={required}
        onChange={e => onChange(e.target.value)}
      />
      <button type="button" onClick={() => onValidityChange?.(false)}>
        Mark invalid
      </button>
    </div>
  ),
}))

import DatatableFormField from '../DatatableFormField'

const renderField = (
  header: ResultsetColumnHeaderData,
  overrides?: Partial<{
    value: string
    onChange: (value: string) => void
    onValidityChange: (valid: boolean) => void
    disabled: boolean
  }>
) => {
  const onChange = overrides?.onChange ?? vi.fn()
  const onValidityChange = overrides?.onValidityChange ?? vi.fn()
  render(
    <DatatableFormField
      header={header}
      value={overrides?.value ?? ''}
      onChange={onChange}
      onValidityChange={onValidityChange}
      disabled={overrides?.disabled}
    />
  )
  return { onChange, onValidityChange }
}

describe('DatatableFormField', () => {
  it('routes JSON columns to JsonFieldEditor even when display type is TEXT', () => {
    const onChange = vi.fn()
    const onValidityChange = vi.fn()
    renderField(
      {
        columnName: 'extra_payload',
        columnType: ColumnType.Json,
        columnDisplayType: DisplayType.Text,
        isColumnNullable: false,
      },
      { value: '{"a":1}', onChange, onValidityChange }
    )

    expect(screen.getByTestId('json-editor')).toBeTruthy()
    expect(screen.getByText('Extra Payload *')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Mark invalid' }))
    expect(onValidityChange).toHaveBeenCalledWith(false)
  })

  it('renders a checkbox for BOOLEAN columns and toggles string values', () => {
    const onChange = vi.fn()
    renderField(
      {
        columnName: 'is_active',
        columnDisplayType: DisplayType.Boolean,
      },
      { value: 'false', onChange }
    )

    const checkbox = screen.getByRole('checkbox', { name: 'Is Active' })
    expect(checkbox.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(checkbox)
    expect(onChange).toHaveBeenCalledWith('true')
  })

  it('checks the checkbox when value is "true" and passes disabled', () => {
    renderField(
      {
        columnName: 'verified',
        columnDisplayType: DisplayType.Boolean,
      },
      { value: 'true', disabled: true }
    )

    const checkbox = screen.getByRole('checkbox', { name: 'Verified' })
    expect(checkbox.getAttribute('aria-checked')).toBe('true')
    expect(checkbox.hasAttribute('disabled')).toBe(true)
  })

  it.each([DisplayType.Codelookup, DisplayType.Codevalue])(
    'renders a dropdown select for %s columns',
    displayType => {
      renderField(
        {
          columnName: 'gender_cd',
          columnDisplayType: displayType,
          isColumnNullable: false,
          columnValues: [
            { id: 1, value: 'Female' },
            { id: 2, value: 'Male' },
          ] as never,
        },
        { value: '1' }
      )

      const trigger = screen.getByRole('combobox', { name: /Gender Cd/ })
      expect(trigger).toBeTruthy()
      expect(screen.getByText('*')).toBeTruthy()
    }
  )

  it('renders a textarea with 4 rows for TEXT columns', () => {
    const onChange = vi.fn()
    renderField(
      {
        columnName: 'remarks',
        columnDisplayType: DisplayType.Text,
        isColumnNullable: false,
      },
      { value: 'initial', onChange }
    )

    const textarea = screen.getByRole('textbox', {
      name: /Remarks/,
    }) as HTMLTextAreaElement
    expect(textarea.tagName).toBe('TEXTAREA')
    expect(textarea.rows).toBe(4)
    expect(textarea.required).toBe(true)
    fireEvent.change(textarea, { target: { value: 'updated note' } })
    expect(onChange).toHaveBeenCalledWith('updated note')
  })

  it('renders a date input for DATE columns', () => {
    renderField(
      {
        columnName: 'birth_date',
        columnDisplayType: DisplayType.Date,
      },
      { value: '2026-01-15' }
    )

    const input = screen.getByLabelText('Birth Date') as HTMLInputElement
    expect(input.type).toBe('date')
    expect(input.maxLength).toBe(-1)
  })

  it('renders a datetime-local input with step=1 for DATETIME columns', () => {
    renderField({
      columnName: 'checked_at',
      columnDisplayType: DisplayType.Datetime,
    })

    const input = screen.getByLabelText('Checked At') as HTMLInputElement
    expect(input.type).toBe('datetime-local')
    expect(input.step).toBe('1')
  })

  it('renders a number input with step=1 for INTEGER columns', () => {
    renderField({
      columnName: 'dependents',
      columnDisplayType: DisplayType.Integer,
    })

    const input = screen.getByLabelText('Dependents') as HTMLInputElement
    expect(input.type).toBe('number')
    expect(input.step).toBe('1')
  })

  it.each([DisplayType.Decimal, DisplayType.Float])(
    'renders a number input with step=any for %s columns',
    displayType => {
      renderField({
        columnName: 'score',
        columnDisplayType: displayType,
      })

      const input = screen.getByLabelText('Score') as HTMLInputElement
      expect(input.type).toBe('number')
      expect(input.step).toBe('any')
    }
  )

  it('renders a text input with maxLength when columnLength is set', () => {
    const onChange = vi.fn()
    renderField(
      {
        columnName: 'external_ref',
        columnDisplayType: DisplayType.String,
        columnLength: 25,
        isColumnNullable: false,
      },
      { value: 'ABC', onChange }
    )

    const input = screen.getByRole('textbox', {
      name: /External Ref/,
    }) as HTMLInputElement
    expect(input.type).toBe('text')
    expect(input.maxLength).toBe(25)
    expect(input.required).toBe(true)
    expect(screen.getByText('*')).toBeTruthy()
    fireEvent.change(input, { target: { value: 'XYZ' } })
    expect(onChange).toHaveBeenCalledWith('XYZ')
  })

  it('omits required marker and maxLength when nullable and no length', () => {
    renderField({
      columnName: 'nickname',
      columnDisplayType: DisplayType.String,
      isColumnNullable: true,
    })

    const input = screen.getByRole('textbox', {
      name: 'Nickname',
    }) as HTMLInputElement
    expect(input.required).toBe(false)
    expect(input.hasAttribute('maxlength')).toBe(false)
    expect(screen.queryByText('*')).toBeNull()
  })
})
