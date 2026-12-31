/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useFormText } from './useFormText'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { WorkingCapitalProductTemplate } from '../workingCapitalProductsApi'
import {
  detailsErrors,
  MIN_DATE,
  maxDate,
  type WorkingCapitalFormState,
} from '../workingCapitalProductFormUtils'
import { ChoiceField, TextField } from './FormField'

export interface StepProps {
  form: WorkingCapitalFormState
  update: (changes: Partial<WorkingCapitalFormState>) => void
  template: WorkingCapitalProductTemplate
  /** Shown once the user has tried to move on, so a new form starts clean */
  showErrors: boolean
}

const WcDetailsStep = ({ form, update, template, showErrors }: StepProps) => {
  const errors = showErrors ? detailsErrors(form) : {}
  const label = useFormText('details')
  return (
    <div className="flex flex-col gap-6">
      <TextField
        label={label('name')}
        required
        maxLength={100}
        value={form.name}
        onChange={name => update({ name })}
        error={errors.name}
      />
      <div className="flex flex-col md:flex-row gap-6">
        <TextField
          label={label('shortName')}
          required
          maxLength={4}
          value={form.shortName}
          onChange={shortName => update({ shortName })}
          error={errors.shortName}
        />
        <TextField
          label={label('externalId')}
          maxLength={100}
          value={form.externalId}
          onChange={externalId => update({ externalId })}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="wc-description">{label('description')}</Label>
        <Textarea
          id="wc-description"
          maxLength={500}
          className="min-h-[100px]"
          value={form.description}
          onChange={e => update({ description: e.target.value })}
        />
      </div>
      <div className="flex flex-col md:flex-row gap-6">
        <TextField
          label={label('startDate')}
          type="date"
          min={MIN_DATE}
          max={maxDate()}
          value={form.startDate}
          onChange={startDate => update({ startDate })}
        />
        <TextField
          label={label('closeDate')}
          type="date"
          min={form.startDate || MIN_DATE}
          max={maxDate()}
          value={form.closeDate}
          onChange={closeDate => update({ closeDate })}
          error={errors.closeDate}
        />
      </div>
      <ChoiceField
        label={label('fund')}
        placeholder={label('fundPlaceholder')}
        clearLabel={label('noFund')}
        value={form.fundId}
        onChange={fundId => update({ fundId })}
        options={(template.fundOptions ?? []).map(o => ({
          id: o.id,
          name: o.name,
        }))}
        className="w-full md:w-[48%] space-y-2"
      />
    </div>
  )
}

export default WcDetailsStep
