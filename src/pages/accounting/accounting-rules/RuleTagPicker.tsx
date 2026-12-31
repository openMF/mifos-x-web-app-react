/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import type { CodeValueData } from '@/fineract-api'

interface RuleTagPickerProps {
  side: 'debit' | 'credit'
  options: CodeValueData[]
  selected: number[]
  onSelectedChange: (ids: number[]) => void
  allowMultiple: boolean
  onAllowMultipleChange: (value: boolean) => void
}

const RuleTagPicker = ({
  side,
  options,
  selected,
  onSelectedChange,
  allowMultiple,
  onAllowMultipleChange,
}: RuleTagPickerProps) => {
  const title = side === 'debit' ? 'Debit' : 'Credit'

  const toggle = (id: number, checked: boolean) =>
    onSelectedChange(
      checked ? [...selected, id] : selected.filter(s => s !== id)
    )

  return (
    <div className="flex flex-wrap gap-6">
      <fieldset
        className="w-full md:w-[48%] space-y-2"
        aria-describedby={`${side}-tags-hint`}
      >
        <legend className="text-sm font-medium mb-2">{title} Tags*</legend>
        <p id={`${side}-tags-hint`} className="sr-only">
          Select at least one tag.
        </p>
        {options.length === 0 ? (
          <p className="rounded-md border border-input px-3 py-2 text-sm text-muted-foreground">
            No {side} tags are set up. Add values to the account tag codes under
            System &gt; Manage Codes.
          </p>
        ) : (
          <div className="max-h-48 overflow-y-auto rounded-md border border-input p-3 space-y-2">
            {options.map(option => (
              <div key={option.id} className="flex items-center gap-2">
                <Checkbox
                  id={`${side}-tag-${option.id}`}
                  checked={selected.includes(option.id!)}
                  onCheckedChange={checked =>
                    toggle(option.id!, checked === true)
                  }
                />
                <Label
                  htmlFor={`${side}-tag-${option.id}`}
                  className="font-normal"
                >
                  {option.name}
                </Label>
              </div>
            ))}
          </div>
        )}
      </fieldset>
      <div className="flex items-center gap-2">
        <Checkbox
          id={`${side}-allow-multiple`}
          checked={allowMultiple}
          onCheckedChange={checked => onAllowMultipleChange(checked === true)}
        />
        <Label htmlFor={`${side}-allow-multiple`} className="font-normal">
          Multiple {title} Entries Allowed
        </Label>
      </div>
    </div>
  )
}

export default RuleTagPicker
