/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { FormValue } from '../config/formState'
import type { TemplateField as TemplateFieldConfig } from '../config/steps'

interface TemplateFieldProps {
  field: TemplateFieldConfig
  value: FormValue
  onChange: (value: FormValue) => void
  label: string
  /** A select's option values, each shown through `optionLabel`. */
  options?: readonly (string | number)[]
  optionLabel?: (value: string | number) => string
  hint?: string | null
  /** The error to show now; the caller decides when one is shown. */
  error?: string | null
  locked?: boolean
  onBlur?: () => void
}

const isEmpty = (value: FormValue) => value === null || value === ''

/**
 * One field of a template step. A number is kept as a number (or '' while
 * empty) and a select keeps the option's own value, as the Angular form does,
 * so the request matches Angular's.
 */
const TemplateField = ({
  field,
  value,
  onChange,
  label,
  options = [],
  optionLabel = String,
  hint,
  error,
  locked = false,
  onBlur,
}: TemplateFieldProps) => {
  const { t } = useTranslation('common')
  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy =
    [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined
  const shared = {
    id,
    disabled: locked,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy,
    'aria-required': field.required || undefined,
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        {label}
        {field.required && <span aria-hidden="true"> *</span>}
      </Label>

      {field.type === 'select' ? (
        <Select
          value={isEmpty(value) ? '' : String(value)}
          onValueChange={selected =>
            onChange(
              options.find(option => String(option) === selected) ?? selected
            )
          }
          disabled={locked}
        >
          <SelectTrigger {...shared} onBlur={onBlur} className="w-full">
            <SelectValue placeholder={t('ui.selectOption')} />
          </SelectTrigger>
          <SelectContent>
            {options.map(option => (
              <SelectItem key={option} value={String(option)}>
                {optionLabel(option)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Input
          {...shared}
          type={field.type}
          inputMode={field.type === 'number' ? 'decimal' : undefined}
          min={field.min}
          maxLength={field.maxLength}
          value={isEmpty(value) ? '' : String(value)}
          onChange={event => {
            if (field.type === 'text') {
              onChange(event.target.value)
              return
            }
            const number = event.target.valueAsNumber
            onChange(Number.isNaN(number) ? '' : number)
          }}
          onBlur={onBlur}
        />
      )}

      {hint && (
        <p id={hintId} className="text-xs text-zinc-500 dark:text-zinc-400">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  )
}

export default TemplateField
