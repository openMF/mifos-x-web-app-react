/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useFormText } from './useFormText'
import { useId } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import {
  OVERRIDE_KEYS,
  settingsErrors,
  type OverrideKey,
} from '../workingCapitalProductFormUtils'
import { ChoiceField, TextField } from './FormField'
import type { StepProps } from './WcDetailsStep'

const Toggle = ({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) => {
  const id = useId()
  return (
    <div className="flex items-center gap-3">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={v => onChange(v === true)}
      />
      <Label htmlFor={id} className="cursor-pointer font-normal">
        {label}
      </Label>
    </div>
  )
}

const WcSettingsStep = ({ form, update, template, showErrors }: StepProps) => {
  const errors = showErrors ? settingsErrors(form) : {}
  const label = useFormText('settings')
  const hasBucket = form.delinquencyBucketId !== ''
  const hasBreach = form.breachId !== ''
  const setAll = (on: boolean) =>
    update({
      allowAttributeConfiguration: on,
      allowAttributeOverrides: Object.fromEntries(
        OVERRIDE_KEYS.map(key => [key, on])
      ) as Record<OverrideKey, boolean>,
    })
  const startTypes = (options?: { id: string; value: string }[]) =>
    (options ?? []).map(o => ({ id: o.id, name: o.value }))
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col md:flex-row gap-6">
        <ChoiceField
          label={label('amortizationType')}
          required
          placeholder={label('amortizationPlaceholder')}
          value={form.amortizationType}
          onChange={amortizationType => update({ amortizationType })}
          options={(template.amortizationTypeOptions ?? []).map(o => ({
            id: o.id,
            name: o.value,
          }))}
          error={errors.amortizationType}
        />
        <TextField
          label={label('npvDayCount')}
          required
          type="number"
          min="1"
          value={form.npvDayCount}
          onChange={npvDayCount => update({ npvDayCount })}
          error={errors.npvDayCount}
        />
      </div>

      <fieldset className="space-y-3 rounded-md border p-4">
        <legend className="px-1 text-sm font-medium">
          {label('overridesTitle')}
        </legend>
        <Toggle
          label={label('allowAttributeConfiguration')}
          checked={form.allowAttributeConfiguration}
          onChange={setAll}
        />
        <div className="grid gap-3 pl-6 md:grid-cols-2">
          {OVERRIDE_KEYS.map(key => (
            <Toggle
              key={key}
              label={label(`overrides.${key}`)}
              checked={form.allowAttributeOverrides[key]}
              onChange={on =>
                update({
                  allowAttributeOverrides: {
                    ...form.allowAttributeOverrides,
                    [key]: on,
                  },
                })
              }
            />
          ))}
        </div>
      </fieldset>

      <ChoiceField
        label={label('delinquencyBucket')}
        placeholder={label('bucketPlaceholder')}
        clearLabel={label('none')}
        value={form.delinquencyBucketId}
        onChange={delinquencyBucketId => update({ delinquencyBucketId })}
        options={(template.delinquencyBucketOptions ?? []).map(o => ({
          id: o.id,
          name: o.name,
        }))}
        className="w-full md:w-[48%] space-y-2"
      />
      {hasBucket && (
        <div className="flex flex-col md:flex-row gap-6">
          <TextField
            label={label('delinquencyGraceDays')}
            type="number"
            min="0"
            value={form.delinquencyGraceDays}
            onChange={delinquencyGraceDays => update({ delinquencyGraceDays })}
            error={errors.delinquencyGraceDays}
          />
          <ChoiceField
            label={label('delinquencyStartType')}
            placeholder={label('startTypePlaceholder')}
            value={form.delinquencyStartType}
            onChange={delinquencyStartType => update({ delinquencyStartType })}
            options={startTypes(template.delinquencyStartTypeOptions)}
          />
        </div>
      )}

      <div className="flex flex-col md:flex-row gap-6">
        <ChoiceField
          label={label('breach')}
          placeholder={label('breachPlaceholder')}
          clearLabel={label('none')}
          value={form.breachId}
          onChange={breachId => update({ breachId })}
          options={(template.breachOptions ?? []).map(o => ({
            id: o.id,
            name: o.name,
          }))}
        />
        {hasBreach && (
          <ChoiceField
            label={label('nearBreach')}
            placeholder={label('nearBreachPlaceholder')}
            clearLabel={label('none')}
            value={form.nearBreachId}
            onChange={nearBreachId => update({ nearBreachId })}
            options={(template.nearBreachOptions ?? []).map(o => ({
              id: o.id,
              name: o.name,
            }))}
          />
        )}
      </div>
      {hasBreach && (
        <div className="flex flex-col md:flex-row gap-6">
          <TextField
            label={label('breachGraceDays')}
            type="number"
            min="0"
            value={form.breachGraceDays}
            onChange={breachGraceDays => update({ breachGraceDays })}
            error={errors.breachGraceDays}
          />
          <ChoiceField
            label={label('breachStartType')}
            placeholder={label('startTypePlaceholder')}
            value={form.breachStartType}
            onChange={breachStartType => update({ breachStartType })}
            options={startTypes(template.breachStartTypeOptions)}
          />
        </div>
      )}
    </div>
  )
}

export default WcSettingsStep
