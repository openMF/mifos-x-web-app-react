/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { holdsExactly } from '../config/exactNumber'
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
 * Radix Select can't take '' as an item's value, so an empty option, such as
 * the delinquency bucket's "None", goes by this one.
 */
const EMPTY_OPTION = '__empty__'

const itemValue = (option: string | number) =>
  option === '' ? EMPTY_OPTION : String(option)

/**
 * One field of a template step. A number is kept as a number (or '' while
 * empty) and a select keeps the option's own value, as the Angular form does,
 * so the request matches Angular's. Only a number with more digits than a
 * number can hold stays as typed, for `fieldError` to refuse.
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

  const notes = (
    <>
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
    </>
  )

  if (field.type === 'checkbox') {
    // The box sits on the inputs' row, its label beside it
    return (
      <div className="space-y-2 md:pt-5.5">
        <div className="flex min-h-9 items-center gap-3">
          <Checkbox
            {...shared}
            checked={value === true}
            onCheckedChange={checked => onChange(checked === true)}
            onBlur={onBlur}
          />
          <Label htmlFor={id} className="cursor-pointer font-normal">
            {label}
          </Label>
        </div>
        {notes}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        {label}
        {field.required && <span aria-hidden="true"> *</span>}
      </Label>

      {field.type === 'select' ? (
        <Select
          // Unset shows the empty option where there is one, as Angular does
          value={
            isEmpty(value)
              ? options.includes('')
                ? EMPTY_OPTION
                : ''
              : String(value)
          }
          onValueChange={selected =>
            onChange(
              options.find(option => itemValue(option) === selected) ?? selected
            )
          }
          disabled={locked}
        >
          <SelectTrigger {...shared} onBlur={onBlur} className="w-full">
            <SelectValue placeholder={t('ui.selectOption')} />
          </SelectTrigger>
          <SelectContent>
            {options.map(option => (
              <SelectItem key={option} value={itemValue(option)}>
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
          max={field.max}
          // Fractions are the field's to limit (decimals), not the browser's
          step={
            field.type === 'number'
              ? field.decimals === 0
                ? 1
                : 'any'
              : undefined
          }
          maxLength={field.maxLength}
          value={isEmpty(value) ? '' : String(value)}
          onChange={event => {
            if (field.type === 'text') {
              onChange(event.target.value)
              return
            }
            const { value: text, valueAsNumber: number } = event.target
            if (Number.isNaN(number)) onChange('')
            else onChange(holdsExactly(text) ? number : text)
          }}
          onBlur={onBlur}
        />
      )}

      {notes}
    </div>
  )
}

export default TemplateField
