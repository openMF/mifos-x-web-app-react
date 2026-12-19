/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

interface SelectProps {
  selectLabel: string
  selectValue: string
  selectOnChange: (value: string) => void
  selectPlaceholder: string
  selectOptions: { id: number | string; name: string }[]
  selectClassname?: string
  selectEmptyMessage?: string
  disabled?: boolean
  /**
   * Tells assistive technology the field must be filled in. The label's
   * asterisk is only seen, so a required select should set this too.
   */
  required?: boolean
  /** Marks the select as failing validation, for assistive technology */
  invalid?: boolean
  /** The id of the message that says what is wrong with the value */
  describedBy?: string
}

const AppSelect = ({
  selectLabel,
  selectValue,
  selectOnChange,
  selectPlaceholder,
  selectOptions,
  selectClassname = 'w-full md:w-[48%] space-y-2',
  selectEmptyMessage,
  disabled = false,
  required = false,
  invalid = false,
  describedBy,
}: SelectProps) => {
  const { t } = useTranslation('common')
  const selectId = useId()

  return (
    <div className={`${selectClassname}`}>
      <Label htmlFor={selectId}>{selectLabel}</Label>
      <Select
        value={selectValue}
        onValueChange={selectOnChange}
        disabled={disabled}
      >
        <SelectTrigger
          id={selectId}
          className="w-full"
          aria-required={required || undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
        >
          <SelectValue placeholder={selectPlaceholder} />
        </SelectTrigger>
        <SelectContent>
          {selectOptions.length === 0 ? (
            <p className="text-muted-foreground px-2 py-1.5 text-sm">
              {selectEmptyMessage ?? t('ui.noOptions')}
            </p>
          ) : (
            <SelectGroup>
              {selectOptions.map(opt => (
                <SelectItem key={opt.id} value={opt.id.toString()}>
                  {opt.name}
                </SelectItem>
              ))}
            </SelectGroup>
          )}
        </SelectContent>
      </Select>
    </div>
  )
}

export default AppSelect
