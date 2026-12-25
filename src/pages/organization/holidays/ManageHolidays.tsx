/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import type { AxiosError } from 'axios'
import { format, parseISO } from 'date-fns'

import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import AppSelect from '@/components/custom/select/AppSelect'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  HolidaysApi,
  OfficesApi,
  type PostHolidaysRequest,
} from '@/fineract-api'
import { runWizardEmbeddedSubmit } from '@/pages/configuration-wizard/maker-checker'
import type { WizardFormCallbacks } from '@/pages/configuration-wizard/types'
import { useWizardOffices } from '@/pages/configuration-wizard/use-wizard-offices'
import {
  WizardFieldError,
  WizardOfficesFormStatus,
} from '@/pages/configuration-wizard/WizardFormFeedback'

// repayment scheduling options
const REPAYMENT_TYPES = [
  { id: 'RESCHEDULE_TO_NEXT_REPAYMENT', name: 'Reschedule to Next Repayment' },
]

const officesApi = new OfficesApi(getConfiguration())
const holidaysApi = new HolidaysApi(getConfiguration())

const HOLIDAY_DATE_FORMAT = 'dd MMMM yyyy'

type HolidayCreateRequest = PostHolidaysRequest & {
  reschedulingType: number
}

const HOLIDAY_RESCHEDULING_TYPES = {
  RESCHEDULE_TO_NEXT_REPAYMENT: 1,
  RESCHEDULE_TO_SPECIFIC_DATE: 2,
} as const

type HolidayApiErrorResponse = {
  defaultUserMessage?: string
  developerMessage?: string
  errors?: Array<{
    defaultUserMessage?: string
    developerMessage?: string
  }>
}

const formatHolidayDate = (date: string) =>
  format(parseISO(date), HOLIDAY_DATE_FORMAT)

const isSupportedIsoDate = (value: string): boolean => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  if (year < 1) return false
  const parsed = new Date(2000, 0, 1)
  parsed.setFullYear(year, month, day)
  return (
    parsed.getFullYear() === year &&
    parsed.getMonth() === month &&
    parsed.getDate() === day
  )
}

const compareIsoDates = (a: string, b: string): number => {
  const matchA = /^(\d+)-(\d{2})-(\d{2})$/.exec(a)
  const matchB = /^(\d+)-(\d{2})-(\d{2})$/.exec(b)
  if (!matchA || !matchB) {
    return a.localeCompare(b)
  }
  const yearDiff = Number(matchA[1]) - Number(matchB[1])
  if (yearDiff !== 0) return yearDiff
  const monthDiff = Number(matchA[2]) - Number(matchB[2])
  if (monthDiff !== 0) return monthDiff
  return Number(matchA[3]) - Number(matchB[3])
}

const getHolidayReschedulingPayload = (repaymentType: string) => {
  if (repaymentType === 'RESCHEDULE_TO_NEXT_REPAYMENT') {
    return {
      reschedulingType: HOLIDAY_RESCHEDULING_TYPES.RESCHEDULE_TO_NEXT_REPAYMENT,
    }
  }

  if (repaymentType === 'RESCHEDULE_TO_NEXT_MEETING') {
    throw new Error(
      'Reschedule to Next Meeting requires a backend-provided next meeting date. Add that date to the form/API response before submitting.'
    )
  }

  throw new Error(`Unsupported repayment scheduling type: ${repaymentType}`)
}

const getHolidayApiErrorMessage = (error: unknown) => {
  const axiosError = error as AxiosError<HolidayApiErrorResponse>
  const responseData = axiosError.response?.data

  return (
    responseData?.errors?.[0]?.defaultUserMessage ||
    responseData?.errors?.[0]?.developerMessage ||
    responseData?.defaultUserMessage ||
    responseData?.developerMessage
  )
}

const getHolidayErrorMessage = (error: unknown) =>
  getHolidayApiErrorMessage(error) ||
  (error as AxiosError).message ||
  'Failed to create holiday'

interface ManageHolidaysProps {
  wizard?: WizardFormCallbacks
}

const ManageHolidays = ({ wizard }: ManageHolidaysProps = {}) => {
  const { t } = useTranslation(['organization', 'common'])
  const navigate = useNavigate()
  const isEmbedded = Boolean(wizard?.embedded)
  const { offices, loadingOffices, mountedRef } = useWizardOffices(
    wizard,
    officesApi
  )
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<{
    field: 'name' | 'fromDate' | 'toDate' | 'repaymentType' | 'offices'
    message: string
  } | null>(null)
  const submittingRef = useRef(false)
  const nameRef = useRef<HTMLInputElement>(null)
  const fromDateRef = useRef<HTMLInputElement>(null)
  const toDateRef = useRef<HTMLInputElement>(null)
  const repaymentTypeRef = useRef<HTMLButtonElement>(null)
  const firstOfficeRef = useRef<HTMLButtonElement>(null)
  const wizardInFlight = Boolean(isEmbedded && wizard?.inFlight)
  const isBusy = isSubmitting || wizardInFlight

  const repaymentOptions = isEmbedded
    ? [
        {
          id: 'RESCHEDULE_TO_NEXT_REPAYMENT',
          name: t('configurationWizard.forms.rescheduleToNextRepayment'),
        },
      ]
    : REPAYMENT_TYPES

  // form state
  const [form, setForm] = useState({
    name: '',
    fromDate: '',
    toDate: '',
    repaymentType: '',
    description: '',
    offices: [] as number[],
  })

  const buildPayload = (
    reschedulingPayload: ReturnType<typeof getHolidayReschedulingPayload>
  ): HolidayCreateRequest => ({
    name: form.name.trim(),
    description: form.description.trim(),
    fromDate: formatHolidayDate(form.fromDate),
    toDate: formatHolidayDate(form.toDate),
    ...reschedulingPayload,
    offices: form.offices.map(officeId => ({ officeId })),
    locale: 'en',
    dateFormat: HOLIDAY_DATE_FORMAT,
  })

  const handleChange = (field: keyof typeof form, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }))
    if (isEmbedded) {
      if (fieldError?.field === field) {
        setFieldError(null)
      }
      if (errorMessage) {
        setErrorMessage(null)
      }
      wizard?.onClearStepError?.()
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (isEmbedded) {
      if (submittingRef.current || wizardInFlight || loadingOffices) return

      if (!form.name.trim()) {
        setFieldError({
          field: 'name',
          message: t('configurationWizard.forms.holidayNameRequired'),
        })
        nameRef.current?.focus()
        return
      }
      if (!form.fromDate) {
        setFieldError({
          field: 'fromDate',
          message: t('configurationWizard.forms.holidayDatesRequired'),
        })
        fromDateRef.current?.focus()
        return
      }
      if (!isSupportedIsoDate(form.fromDate)) {
        setFieldError({
          field: 'fromDate',
          message: t('configurationWizard.forms.holidayDateUnsupported'),
        })
        fromDateRef.current?.focus()
        return
      }
      if (!form.toDate) {
        setFieldError({
          field: 'toDate',
          message: t('configurationWizard.forms.holidayDatesRequired'),
        })
        toDateRef.current?.focus()
        return
      }
      if (!isSupportedIsoDate(form.toDate)) {
        setFieldError({
          field: 'toDate',
          message: t('configurationWizard.forms.holidayDateUnsupported'),
        })
        toDateRef.current?.focus()
        return
      }
      if (compareIsoDates(form.toDate, form.fromDate) < 0) {
        setFieldError({
          field: 'toDate',
          message: t('configurationWizard.forms.holidayDateOrder'),
        })
        toDateRef.current?.focus()
        return
      }
      if (!form.repaymentType) {
        setFieldError({
          field: 'repaymentType',
          message: t('configurationWizard.forms.repaymentTypeRequired'),
        })
        repaymentTypeRef.current?.focus()
        return
      }
      if (form.offices.length === 0) {
        setFieldError({
          field: 'offices',
          message: t('configurationWizard.forms.holidayOfficesRequired'),
        })
        firstOfficeRef.current?.focus()
        return
      }

      let reschedulingPayload: ReturnType<typeof getHolidayReschedulingPayload>
      try {
        reschedulingPayload = getHolidayReschedulingPayload(form.repaymentType)
      } catch {
        setErrorMessage(t('configurationWizard.forms.invalidRepaymentOption'))
        return
      }

      const payload = buildPayload(reschedulingPayload)
      await runWizardEmbeddedSubmit({
        wizard,
        sendRequest: () =>
          new HolidaysApi(
            wizard?.getApiConfig?.() ?? getConfiguration()
          ).createNewHoliday(payload),
        isMounted: () => mountedRef.current,
        submittingRef,
        setSubmitting: setIsSubmitting,
        clearErrors: () => {
          setFieldError(null)
          setErrorMessage(null)
          wizard?.onClearStepError?.()
        },
        logLabel: 'Failed to create holiday',
        onError: err =>
          setErrorMessage(
            getHolidayApiErrorMessage(err) ||
              t('configurationWizard.forms.holidayCreateError')
          ),
      })
      return
    }

    if (isSubmitting) return

    if (
      !form.name.trim() ||
      !form.fromDate ||
      !form.toDate ||
      !form.repaymentType ||
      form.offices.length === 0
    ) {
      alert('Please fill all required fields.')
      return
    }

    let reschedulingPayload: ReturnType<typeof getHolidayReschedulingPayload>
    try {
      reschedulingPayload = getHolidayReschedulingPayload(form.repaymentType)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Invalid repayment option.')
      return
    }

    const payload = buildPayload(reschedulingPayload)

    try {
      setIsSubmitting(true)
      await holidaysApi.createNewHoliday(payload)
      alert('Holiday created successfully!')
      navigate('/organization/holidays')
    } catch (err) {
      console.error('Failed to create holiday', err)
      alert(getHolidayErrorMessage(err))
    } finally {
      setIsSubmitting(false)
    }
  }

  const formCard = (
    <div
      className={
        isEmbedded
          ? 'bg-white dark:bg-zinc-900 rounded-md border p-6 sm:p-8 shadow max-w-2xl'
          : 'bg-white dark:bg-zinc-900 rounded-md border p-8 shadow max-w-2xl mx-auto'
      }
    >
      {!isEmbedded && <h2 className="text-2xl font-semibold mb-6">Create</h2>}

      {isEmbedded && (
        <WizardOfficesFormStatus
          loadingOffices={loadingOffices}
          errorMessage={errorMessage ?? wizard?.initialError ?? null}
          isBusy={isBusy}
        />
      )}

      <form
        className="space-y-6"
        onSubmit={handleSubmit}
        noValidate={isEmbedded}
      >
        {/* Name */}
        <div className="space-y-2">
          <Label htmlFor="holiday-name">
            {isEmbedded
              ? t('configurationWizard.forms.holidayNameLabel')
              : 'Name*'}
          </Label>
          <Input
            id="holiday-name"
            ref={nameRef}
            value={form.name}
            onChange={e => handleChange('name', e.target.value)}
            required
            aria-required={isEmbedded || undefined}
            aria-invalid={isEmbedded ? fieldError?.field === 'name' : undefined}
            aria-describedby={
              isEmbedded && fieldError?.field === 'name'
                ? 'holiday-name-error'
                : undefined
            }
          />
          <WizardFieldError
            id="holiday-name-error"
            show={isEmbedded && fieldError?.field === 'name'}
            message={fieldError?.message}
          />
        </div>

        {/* From Date */}
        <div className="space-y-2">
          <Label htmlFor="holiday-from-date">
            {isEmbedded
              ? t('configurationWizard.forms.holidayFromDateLabel')
              : 'From Date*'}
          </Label>
          <Input
            id="holiday-from-date"
            ref={fromDateRef}
            type="date"
            value={form.fromDate}
            onChange={e => handleChange('fromDate', e.target.value)}
            required
            aria-required={isEmbedded || undefined}
            aria-invalid={
              isEmbedded ? fieldError?.field === 'fromDate' : undefined
            }
            aria-describedby={
              isEmbedded && fieldError?.field === 'fromDate'
                ? 'holiday-from-date-error'
                : undefined
            }
          />
          <WizardFieldError
            id="holiday-from-date-error"
            show={isEmbedded && fieldError?.field === 'fromDate'}
            message={fieldError?.message}
          />
        </div>

        {/* To Date */}
        <div className="space-y-2">
          <Label htmlFor="holiday-to-date">
            {isEmbedded
              ? t('configurationWizard.forms.holidayToDateLabel')
              : 'To Date*'}
          </Label>
          <Input
            id="holiday-to-date"
            ref={toDateRef}
            type="date"
            value={form.toDate}
            onChange={e => handleChange('toDate', e.target.value)}
            required
            aria-required={isEmbedded || undefined}
            aria-invalid={
              isEmbedded ? fieldError?.field === 'toDate' : undefined
            }
            aria-describedby={
              isEmbedded && fieldError?.field === 'toDate'
                ? 'holiday-to-date-error'
                : undefined
            }
          />
          <WizardFieldError
            id="holiday-to-date-error"
            show={isEmbedded && fieldError?.field === 'toDate'}
            message={fieldError?.message}
          />
        </div>

        {/* Repayment Scheduling Type */}
        <div className="space-y-2 w-full">
          <AppSelect
            selectLabel={
              isEmbedded
                ? t('configurationWizard.forms.repaymentTypeLabel')
                : 'Repayment Scheduling Type*'
            }
            selectPlaceholder={
              isEmbedded
                ? t('configurationWizard.forms.repaymentTypePlaceholder')
                : 'Select'
            }
            selectValue={form.repaymentType}
            selectOnChange={val => handleChange('repaymentType', val)}
            selectClassname="w-full space-y-2"
            triggerRef={isEmbedded ? repaymentTypeRef : undefined}
            selectRequired={isEmbedded || undefined}
            selectInvalid={
              isEmbedded ? fieldError?.field === 'repaymentType' : undefined
            }
            selectDescribedBy={
              isEmbedded && fieldError?.field === 'repaymentType'
                ? 'holiday-repayment-type-error'
                : undefined
            }
            selectOptions={repaymentOptions}
          />
          <WizardFieldError
            id="holiday-repayment-type-error"
            show={isEmbedded && fieldError?.field === 'repaymentType'}
            message={fieldError?.message}
          />
        </div>

        {/* Description */}
        <div className="space-y-2">
          <Label htmlFor="holiday-description">
            {isEmbedded
              ? t('configurationWizard.forms.descriptionLabel')
              : 'Description'}
          </Label>
          <Input
            id="holiday-description"
            value={form.description}
            onChange={e => handleChange('description', e.target.value)}
          />
        </div>

        {/* Offices checkboxes */}
        <fieldset
          className="min-w-0 space-y-2 pt-2"
          aria-describedby={
            isEmbedded && fieldError?.field === 'offices'
              ? 'holiday-offices-error'
              : undefined
          }
        >
          <legend className="text-sm font-medium leading-none">
            {isEmbedded
              ? t('configurationWizard.forms.applicableOfficesLabel')
              : 'Select applicable offices'}
          </legend>
          {offices
            .filter(o => o.id != null)
            .map((o, index) => (
              <div key={o.id} className="flex items-center gap-2">
                <Checkbox
                  id={`office-${o.id}`}
                  ref={index === 0 ? firstOfficeRef : undefined}
                  aria-invalid={
                    isEmbedded ? fieldError?.field === 'offices' : undefined
                  }
                  checked={form.offices.includes(o.id as number)}
                  onCheckedChange={v => {
                    if (isEmbedded) {
                      if (fieldError?.field === 'offices') {
                        setFieldError(null)
                      }
                      if (errorMessage) {
                        setErrorMessage(null)
                      }
                    }
                    setForm(prev => {
                      const updated = new Set(prev.offices)
                      if (v) {
                        updated.add(o.id as number)
                      } else {
                        updated.delete(o.id as number)
                      }
                      return { ...prev, offices: Array.from(updated) }
                    })
                  }}
                />
                <Label htmlFor={`office-${o.id}`} className="select-none">
                  {o.name}
                </Label>
              </div>
            ))}
          <WizardFieldError
            id="holiday-offices-error"
            show={isEmbedded && fieldError?.field === 'offices'}
            message={fieldError?.message}
          />
        </fieldset>

        {/* Actions */}
        <div className="flex justify-center gap-4 pt-4">
          <Button
            type="button"
            variant="outline"
            disabled={isEmbedded && isSubmitting}
            onClick={() =>
              isEmbedded
                ? wizard?.onCancel?.()
                : navigate('/organization/holidays')
            }
          >
            {isEmbedded ? t('common:actions.cancel') : 'Cancel'}
          </Button>
          <Button
            type="submit"
            className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
            disabled={isBusy || (isEmbedded && loadingOffices)}
          >
            {isBusy
              ? isEmbedded
                ? t('configurationWizard.forms.saving')
                : 'Submitting...'
              : isEmbedded
                ? t('common:actions.submit')
                : 'Submit'}
          </Button>
        </div>
      </form>
    </div>
  )

  if (isEmbedded) {
    return formCard
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        items={[
          { label: 'Home', href: '/home' },
          { label: 'Organization', href: '/organization' },
          { label: 'Manage Holidays', href: '/organization/holidays' },
          { label: 'Create', current: true },
        ]}
      />

      {formCard}
    </div>
  )
}

export default ManageHolidays
