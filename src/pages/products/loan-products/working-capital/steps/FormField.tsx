/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useId } from 'react'
import { useFormText } from './useFormText'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import AppSelect from '@/components/custom/select/AppSelect'
import type { FieldError } from '../workingCapitalProductFormUtils'

/** The message under a field whose value is not accepted */
export const FieldMessage = ({
  error,
  id,
}: {
  error?: FieldError
  id?: string
}) => {
  const text = useFormText('errors')
  if (!error) return null
  return (
    <p id={id} role="alert" className="text-sm text-red-600">
      {text(error)}
    </p>
  )
}

interface TextFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  error?: FieldError
  type?: 'text' | 'number' | 'date'
  required?: boolean
  maxLength?: number
  min?: string
  max?: string
  step?: string
  disabled?: boolean
  className?: string
}

/** A labelled input; the label marks a required field with a star */
export const TextField = ({
  label,
  value,
  onChange,
  error,
  type = 'text',
  required,
  className = 'flex-1 space-y-2',
  ...rest
}: TextFieldProps) => {
  const id = useId()
  return (
    <div className={className}>
      <Label htmlFor={id}>
        {label}
        {required ? '*' : ''}
      </Label>
      <Input
        id={id}
        type={type}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-required={required || undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={e => onChange(e.target.value)}
        {...rest}
      />
      <FieldMessage error={error} id={`${id}-error`} />
    </div>
  )
}

interface ChoiceFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  options: { id: number | string; name: string }[]
  placeholder: string
  error?: FieldError
  required?: boolean
  /** Adds an entry that sets the field back to nothing */
  clearLabel?: string
  disabled?: boolean
  className?: string
}

/** The sentinel a select uses for "nothing", since Radix refuses an empty value */
export const NONE = '__none__'

export const ChoiceField = ({
  label,
  value,
  onChange,
  options,
  placeholder,
  error,
  required,
  clearLabel,
  disabled,
  className = 'flex-1 space-y-2',
}: ChoiceFieldProps) => {
  const id = useId()
  return (
    <div className={className}>
      <AppSelect
        selectLabel={`${label}${required ? '*' : ''}`}
        selectPlaceholder={placeholder}
        selectValue={value}
        selectOnChange={v => onChange(v === NONE ? '' : v)}
        selectOptions={[
          ...(clearLabel && value !== ''
            ? [{ id: NONE, name: clearLabel }]
            : []),
          ...options,
        ]}
        selectClassname="space-y-2"
        disabled={disabled}
        selectRequired={required}
        selectInvalid={!!error}
        selectDescribedBy={error ? `${id}-error` : undefined}
      />
      <FieldMessage error={error} id={`${id}-error`} />
    </div>
  )
}
