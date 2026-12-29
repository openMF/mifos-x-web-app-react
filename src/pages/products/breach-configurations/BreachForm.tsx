/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type FormEvent,
} from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { isCurrentTarget, type RequestTarget } from '@/lib/http-client'
import {
  breachConflict,
  createBreach,
  updateBreach,
  type BreachTemplate,
} from './breachesApi'
import {
  AMOUNT_MIN,
  breachPayload,
  NAME_MAX_LENGTH,
  validateBreach,
  type BreachFieldError,
  type BreachFormState,
} from './breachFormState'
import { useBreachText } from './useBreachText'

const PATH = '/products/breach-configurations'

const ErrorText = ({ id, error }: { id: string; error?: BreachFieldError }) => {
  const { t } = useTranslation('products')
  if (!error) return null
  return (
    <p id={id} role="alert" className="text-sm text-red-600">
      {t(`breachConfigurations.errors.${error}`)}
    </p>
  )
}

/** The create and edit form; `breachId` is set on an edit */
const BreachForm = ({
  template,
  initial,
  breachId,
  target,
}: {
  template: BreachTemplate
  initial: BreachFormState
  breachId?: number
  /** Where the form was loaded from, the only place it may save to */
  target: RequestTarget
}) => {
  const navigate = useNavigate()
  const { t } = useTranslation('products')
  const { t: tc } = useTranslation('common')
  const text = useBreachText()
  const formId = useId()

  const [form, setForm] = useState(initial)
  // Errors show once Submit has been tried, then follow the typing
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  // The router still navigates for a form that is gone, so a save that finishes
  // after Cancel must not
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const errors = submitted ? validateBreach(form) : {}

  // Angular returns to the list after a create and to the breach after an edit
  const backTo = breachId === undefined ? PATH : `${PATH}/${breachId}`

  const set = (key: keyof BreachFormState) => (value: string) =>
    setForm(current => ({ ...current, [key]: value }))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setSaveError(null)
    if (saving || Object.keys(validateBreach(form)).length > 0) return
    // Another tab signed in to another tenant, where the id can be another breach
    if (!isCurrentTarget(target)) {
      setSaveError(t('breachConfigurations.tenantChanged'))
      return
    }
    setSaving(true)
    try {
      const payload = breachPayload(form)
      if (breachId === undefined) await createBreach(payload)
      else await updateBreach(breachId, payload)
      if (mounted.current) navigate(backTo)
    } catch (err) {
      console.error('Failed to save breach', err)
      setSaveError(
        breachConflict(err) === 'duplicated'
          ? t('breachConfigurations.form.duplicateName', {
              name: form.name.trim(),
            })
          : (datatableErrorMessage(err) ??
              t('breachConfigurations.form.saveFailed'))
      )
      setSaving(false)
    }
  }

  const input = (
    key: 'name' | 'breachFrequency' | 'breachAmount',
    label: string,
    attributes: ComponentProps<'input'>
  ) => {
    const id = `${formId}-${key}`
    const error = errors[key]
    return (
      <div className="space-y-2">
        <Label htmlFor={id}>{label}*</Label>
        <Input
          id={id}
          value={form[key]}
          aria-required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={e => set(key)(e.target.value)}
          {...attributes}
        />
        <ErrorText id={`${id}-error`} error={error} />
      </div>
    )
  }

  const select = (
    key: 'breachFrequencyType' | 'breachAmountCalculationType',
    label: string,
    options: { id: string; name: string }[]
  ) => {
    const errorId = `${formId}-${key}-error`
    const error = errors[key]
    return (
      <div className="space-y-2">
        <AppSelect
          selectLabel={`${label}*`}
          selectValue={form[key]}
          selectOnChange={set(key)}
          selectPlaceholder={tc('ui.selectOption')}
          selectOptions={options}
          selectClassname="w-full space-y-2"
          selectRequired
          selectInvalid={!!error}
          selectDescribedBy={error ? errorId : undefined}
        />
        <ErrorText id={errorId} error={error} />
      </div>
    )
  }

  return (
    <form
      noValidate
      onSubmit={submit}
      className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm p-6 space-y-6"
    >
      <div className="grid gap-6 md:grid-cols-2">
        <div className="md:col-span-2">
          {input('name', t('breachConfigurations.fields.name'), {
            maxLength: NAME_MAX_LENGTH,
          })}
        </div>
        {input('breachFrequency', t('breachConfigurations.fields.frequency'), {
          type: 'number',
          min: 1,
          step: 1,
        })}
        {select(
          'breachFrequencyType',
          t('breachConfigurations.fields.frequencyType'),
          (template.breachFrequencyTypeOptions ?? []).map(option => ({
            id: option.code,
            name: text.frequencyType(option),
          }))
        )}
        {select(
          'breachAmountCalculationType',
          t('breachConfigurations.fields.calculationType'),
          (template.breachAmountCalculationTypeOptions ?? []).map(option => ({
            id: option.code,
            name: text.calculationType(option),
          }))
        )}
        {input('breachAmount', t('breachConfigurations.fields.amount'), {
          type: 'number',
          min: AMOUNT_MIN,
          step: 0.01,
        })}
      </div>

      {saveError && (
        <p role="alert" className="text-sm text-red-600">
          {saveError}
        </p>
      )}

      <div className="flex justify-center gap-4">
        <Button asChild variant="outline">
          <Link to={backTo}>{tc('actions.cancel')}</Link>
        </Button>
        <Button
          type="submit"
          disabled={saving}
          className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
        >
          {saving ? tc('actions.saving') : tc('actions.submit')}
        </Button>
      </div>
    </form>
  )
}

export default BreachForm
