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
import { flushSync } from 'react-dom'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { isAxiosError } from 'axios'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import type { RouteSuccessState } from '@/components/custom/route-success-message/RouteSuccessMessage'
import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { StandingInstructionsApi } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  allowedOptions,
  applyChange,
  buildRequest,
  DESTINATION_OTHER,
  DESTINATION_OWN,
  INITIAL_FORM,
  isClientId,
  MAX_DATE,
  MIN_DATE,
  validateForm,
  visibleFields,
  type AccountOption,
  type EnumOption,
  type FieldName,
  type Owner,
  type TemplateQuery,
} from './standing-instruction-form'
import {
  fineractMessage,
  REQUEST_TIMEOUT,
  useStandingInstructionTemplate,
} from './use-standing-instruction-template'

const standingInstructionsApi = new StandingInstructionsApi(getConfiguration())

/** Fineract lists an "Invalid" frequency that it then refuses to save */
const isUsableFrequency = (option: EnumOption) =>
  !option.code?.endsWith('.invalid')

const enumOptions = (options: EnumOption[] = []) =>
  options.map(option => ({ id: option.id, name: option.value ?? '' }))

const accountOptions = (options: AccountOption[] = []) =>
  options.map(account => ({
    id: account.id,
    name: [account.productName, account.accountNo].filter(Boolean).join(' - '),
  }))

// Not space-y: Radix adds a hidden select after the button, which would give
// the button a bottom margin that the inputs lack. A long value wraps instead
// of being cut off, because the account number at its end tells accounts apart
const SELECT_CLASS = [
  'flex min-w-0 flex-col gap-2 *:min-w-0',
  '**:data-[slot=select-trigger]:h-auto! **:data-[slot=select-trigger]:min-h-9',
  '**:data-[slot=select-trigger]:leading-4 **:data-[slot=select-trigger]:whitespace-normal',
  '**:data-[slot=select-value]:line-clamp-none! **:data-[slot=select-value]:min-w-0',
  '**:data-[slot=select-value]:text-left **:data-[slot=select-value]:wrap-anywhere',
].join(' ')

/** The save may have gone through, so the officer has to check the list */
const UNCONFIRMED = { key: 'unconfirmed' } as const

/** Fineract's own words, or the key of one of ours */
type SaveError = typeof UNCONFIRMED | { key: 'failed' } | { text: string }

/**
 * What to tell the officer about a failed save. Without an answer from
 * Fineract (a timeout or a gateway error) the instruction may have been saved.
 */
const saveErrorMessage = (error: unknown): SaveError => {
  const status = isAxiosError(error) ? error.response?.status : undefined
  if (!status || status >= 500) return UNCONFIRMED

  const text = fineractMessage(error)
  return text ? { text } : { key: 'failed' }
}

const CreateStandingInstruction = () => {
  const { id = '' } = useParams()
  // A different client starts an empty form
  return <CreateStandingInstructionPage key={id} clientId={id} />
}

const CreateStandingInstructionPage = ({ clientId }: { clientId: string }) => {
  const { t } = useTranslation('clients')
  const { t: tc } = useTranslation('common')
  const navigate = useNavigate()
  const fieldId = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const validClientId = isClientId(clientId)
  const listPath = `/clients/${clientId}/standing-instructions`

  const [form, setForm] = useState(INITIAL_FORM)
  const { template, choices, client, stale, failed, failureReason, retry } =
    useStandingInstructionTemplate(clientId, form, setForm)

  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<SaveError>()
  // Fineract keeps names unique. Holding on to the name of an unconfirmed save
  // stops a retry from adding a second instruction
  const [nameLocked, setNameLocked] = useState(false)
  // Blocks a second submit before React has disabled the button
  const savingRef = useRef(false)
  // A save that finishes after the officer left must not pull them back
  const onPage = useRef(true)
  useEffect(() => {
    onPage.current = true
    return () => {
      onPage.current = false
    }
  }, [])

  const owner: Owner = {
    officeId: String(client?.officeId ?? ''),
    clientId,
  }
  const errors = submitted ? validateForm(form) : {}
  const shown = visibleFields(form)

  const change = (field: FieldName, value: string) => {
    setForm(current => applyChange(current, field, value, owner))
    // A refusal is about the old values. The unconfirmed warning stays, as
    // the earlier save may still have gone through
    setSaveError(current => (current === UNCONFIRMED ? current : undefined))
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    // Rendered at once, so the first field with an error can take the focus
    flushSync(() => setSubmitted(true))
    if (Object.keys(validateForm(form)).length) {
      formRef.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus()
      return
    }
    if (stale || savingRef.current) return

    savingRef.current = true
    setSaving(true)
    setSaveError(undefined)
    try {
      const res = await standingInstructionsApi.create5(
        buildRequest(form, owner),
        { timeout: REQUEST_TIMEOUT }
      )
      if (!onPage.current) return
      // With maker-checker the server only queues the request
      const result = res.data as { rollbackTransaction?: boolean }
      navigate(listPath, {
        state: {
          successMessage: t(
            result.rollbackTransaction
              ? 'createStandingInstruction.sentForApproval'
              : 'createStandingInstruction.created'
          ),
        } satisfies RouteSuccessState,
      })
    } catch (err) {
      // The error is not logged whole: it holds the request's credentials
      console.error('Failed to create the standing instruction')
      savingRef.current = false
      setSaving(false)
      const message = saveErrorMessage(err)
      if (message === UNCONFIRMED) setNameLocked(true)
      setSaveError(message)
    }
  }

  const label = (field: FieldName) =>
    `${t(`createStandingInstruction.fields.${field}`)} *`

  const errorId = (field: FieldName) =>
    errors[field] ? `${fieldId}-${field}-error` : undefined

  const errorText = (field: FieldName) =>
    errors[field] && (
      <p id={errorId(field)} className="text-destructive text-sm">
        {t(`createStandingInstruction.errors.${errors[field]}`)}
      </p>
    )

  /**
   * `dependsOn` names the selections the options were loaded for. Until the
   * reload for a new selection arrives, the old options are not offered.
   */
  const select = (
    field: FieldName,
    options: { id: number | string; name: string }[],
    {
      dependsOn = [],
      disabled = false,
    }: { dependsOn?: (keyof TemplateQuery)[]; disabled?: boolean } = {}
  ) => {
    const outdated = dependsOn.some(key => choices?.[key] !== form[key])
    return (
      <div className="min-w-0 space-y-2">
        <AppSelect
          selectLabel={label(field)}
          selectValue={form[field]}
          // Radix reports '' when it is handed a value before the list that
          // holds it has arrived, as "Own account" does. No option is ''
          selectOnChange={value => value && change(field, value)}
          selectPlaceholder={t('createStandingInstruction.select')}
          selectOptions={outdated ? [] : options}
          selectClassname={SELECT_CLASS}
          disabled={saving || disabled || outdated}
          selectRequired
          selectInvalid={Boolean(errors[field])}
          selectDescribedBy={errorId(field)}
        />
        {errorText(field)}
      </div>
    )
  }

  const input = (
    field: FieldName,
    props: ComponentProps<typeof Input>,
    hint?: string
  ) => {
    const inputId = `${fieldId}-${field}`
    const hintId = hint ? `${inputId}-hint` : undefined
    return (
      <div className="min-w-0 space-y-2">
        <Label htmlFor={inputId}>{label(field)}</Label>
        <Input
          {...props}
          disabled={saving}
          id={inputId}
          value={form[field]}
          onChange={e => change(field, e.target.value)}
          aria-required
          aria-invalid={Boolean(errors[field]) || undefined}
          aria-describedby={
            [hintId, errorId(field)].filter(Boolean).join(' ') || undefined
          }
        />
        {hint && (
          <p id={hintId} className="text-muted-foreground text-sm">
            {hint}
          </p>
        )}
        {errorText(field)}
      </div>
    )
  }

  const loadFailure = (canRetry: boolean) => (
    <div role="alert" className="flex flex-wrap items-center gap-4">
      <p className="text-destructive text-sm">
        {t('createStandingInstruction.failedLoad')} {failureReason}
      </p>
      {canRetry && (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            // The button goes away while loading, so the focus moves first
            headingRef.current?.focus()
            retry()
          }}
        >
          {t('createStandingInstruction.retry')}
        </Button>
      )}
    </div>
  )

  const content = () => {
    if (!validClientId) return loadFailure(false)
    if (!template || !client) {
      if (failed) return loadFailure(true)
      return (
        <div role="status" className="space-y-4">
          <span className="sr-only">
            {t('createStandingInstruction.loading')}
          </span>
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      )
    }

    const own = form.destination === DESTINATION_OWN
    const applicantId = `${fieldId}-applicant`
    return (
      <form ref={formRef} onSubmit={submit} noValidate className="space-y-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {input(
            'name',
            {
              maxLength: 100,
              readOnly: nameLocked,
              className: nameLocked ? 'bg-muted' : undefined,
            },
            nameLocked
              ? t('createStandingInstruction.nameLockedHint')
              : undefined
          )}
          <div className="min-w-0 space-y-2">
            <Label htmlFor={applicantId}>
              {t('createStandingInstruction.fields.applicant')}
            </Label>
            <Input
              id={applicantId}
              value={client.displayName ?? ''}
              readOnly
              className="bg-muted"
            />
          </div>
          {select('transferType', enumOptions(template.transferTypeOptions))}
          {select('priority', enumOptions(template.priorityOptions))}
          {select('status', enumOptions(template.statusOptions))}
          {select(
            'fromAccountType',
            enumOptions(template.fromAccountTypeOptions)
          )}
          {select(
            'fromAccountId',
            accountOptions(template.fromAccountOptions),
            {
              dependsOn: ['fromAccountType'],
            }
          )}
          {select('destination', [
            {
              id: DESTINATION_OWN,
              name: t('createStandingInstruction.ownAccount'),
            },
            {
              id: DESTINATION_OTHER,
              name: t('createStandingInstruction.otherBank'),
            },
          ])}
          {select(
            'toOfficeId',
            (template.toOfficeOptions ?? []).map(office => ({
              id: office.id,
              name: office.name ?? '',
            })),
            { disabled: own }
          )}
          {select(
            'toClientId',
            (template.toClientOptions ?? []).map(option => ({
              id: option.id,
              name: option.displayName ?? '',
            })),
            { dependsOn: ['toOfficeId'], disabled: own }
          )}
          {select('toAccountType', enumOptions(template.toAccountTypeOptions))}
          {select('toAccountId', accountOptions(template.toAccountOptions), {
            dependsOn: ['toClientId', 'toAccountType', 'fromAccountId'],
            // For an office with one client Fineract lists every client's
            // accounts until a beneficiary is named
            disabled: !form.toClientId,
          })}
          {select(
            'instructionType',
            enumOptions(
              allowedOptions(
                'instructionType',
                form.toAccountType,
                template.instructionTypeOptions
              )
            )
          )}
          {shown.amount &&
            input('amount', {
              type: 'number',
              inputMode: 'decimal',
              min: 0,
              step: 'any',
            })}
          {input('validFrom', {
            type: 'date',
            min: MIN_DATE,
            max: MAX_DATE,
          })}
          {input('validTill', {
            type: 'date',
            min: form.validFrom || MIN_DATE,
            max: MAX_DATE,
          })}
          {select(
            'recurrenceType',
            enumOptions(
              allowedOptions(
                'recurrenceType',
                form.toAccountType,
                template.recurrenceTypeOptions
              )
            )
          )}
          {shown.interval && (
            <>
              {input('recurrenceInterval', {
                type: 'number',
                inputMode: 'numeric',
                min: 1,
                step: 1,
              })}
              {select(
                'recurrenceFrequency',
                enumOptions(
                  template.recurrenceFrequencyOptions?.filter(isUsableFrequency)
                )
              )}
            </>
          )}
          {shown.monthDay &&
            input(
              'recurrenceOnMonthDay',
              { type: 'date' },
              t('createStandingInstruction.monthDayHint')
            )}
        </div>

        {failed && loadFailure(true)}
        {saveError && (
          <p role="alert" className="text-destructive text-sm">
            {'text' in saveError
              ? saveError.text
              : t(`createStandingInstruction.${saveError.key}`)}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-4">
          <Button
            type="button"
            variant="outline"
            // Leaving now would hide whether the save went through
            disabled={saving}
            onClick={() => navigate(listPath)}
          >
            {tc('actions.cancel')}
          </Button>
          <Button type="submit" disabled={stale || saving}>
            {t(
              saving
                ? 'createStandingInstruction.saving'
                : 'createStandingInstruction.save'
            )}
          </Button>
        </div>
      </form>
    )
  }

  return (
    <div className="min-h-screen px-6 py-10">
      <AppBreadCrumbs
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/clients' },
          ...(client?.displayName
            ? [
                {
                  label: client.displayName,
                  href: `/clients/${clientId}/general`,
                },
              ]
            : []),
          { label: t('standingInstructions.title'), href: listPath },
          { label: t('createStandingInstruction.title'), current: true },
        ]}
      />

      <div className="mt-6 bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm p-6 space-y-6">
        <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold">
          {t('createStandingInstruction.title')}
        </h2>
        {content()}
      </div>
    </div>
  )
}

export default CreateStandingInstruction
