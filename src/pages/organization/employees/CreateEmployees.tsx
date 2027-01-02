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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { CalendarIcon } from 'lucide-react'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Calendar } from '@/components/ui/calendar'
import { format } from 'date-fns'
import { enUS, es, fr, it, type Locale } from 'date-fns/locale'
import { cn } from '@/lib/utils'
import AppSelect from '@/components/custom/select/AppSelect'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'

import { getConfiguration } from '@/lib/fineract-openapi'
import { StaffApi, OfficesApi } from '@/fineract-api'
import { runWizardEmbeddedSubmit } from '@/pages/configuration-wizard/maker-checker'
import type { WizardFormCallbacks } from '@/pages/configuration-wizard/types'
import { useWizardOffices } from '@/pages/configuration-wizard/use-wizard-offices'
import {
  WizardFieldError,
  WizardOfficesFormStatus,
} from '@/pages/configuration-wizard/WizardFormFeedback'

const staffApi = new StaffApi(getConfiguration())
const officesApi = new OfficesApi(getConfiguration())

const DATE_FNS_LOCALES: Record<string, Locale> = {
  en: enUS,
  es,
  fr,
  it,
}

const getDateFnsLocale = (language?: string): Locale => {
  const base = language?.split('-')[0]?.toLowerCase() ?? 'en'
  return DATE_FNS_LOCALES[base] ?? enUS
}

interface CreateEmployeesProps {
  wizard?: WizardFormCallbacks
}

const CreateEmployees = ({ wizard }: CreateEmployeesProps = {}) => {
  const { t, i18n } = useTranslation(['organization', 'common'])
  const navigate = useNavigate()
  const isEmbedded = Boolean(wizard?.embedded)
  const employeeDateLocale = isEmbedded
    ? getDateFnsLocale(i18n.resolvedLanguage ?? i18n.language)
    : undefined
  const { offices, loadingOffices, mountedRef } = useWizardOffices(
    wizard,
    officesApi
  )
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<{
    field: 'officeId' | 'firstname' | 'lastname' | 'joiningDate'
    message: string
  } | null>(null)
  const submittingRef = useRef(false)
  const officeRef = useRef<HTMLButtonElement>(null)
  const firstNameRef = useRef<HTMLInputElement>(null)
  const lastNameRef = useRef<HTMLInputElement>(null)
  const joiningDateRef = useRef<HTMLButtonElement>(null)
  const wizardInFlight = Boolean(isEmbedded && wizard?.inFlight)
  const isBusy = submitting || wizardInFlight

  // form state
  const [formData, setFormData] = useState({
    officeId: '',
    firstname: '',
    lastname: '',
    isLoanOfficer: false,
    mobileNo: '',
    joiningDate: new Date(),
  })

  const buildPayload = (trimmed: boolean) => ({
    officeId: Number(formData.officeId),
    firstname: trimmed ? formData.firstname.trim() : formData.firstname,
    lastname: trimmed ? formData.lastname.trim() : formData.lastname,
    isLoanOfficer: formData.isLoanOfficer,
    mobileNo:
      (trimmed ? formData.mobileNo.trim() : formData.mobileNo) || undefined,
    joiningDate: format(formData.joiningDate, 'yyyy-MM-dd'),
    dateFormat: 'yyyy-MM-dd',
    locale: 'en',
  })

  // handle form submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (isEmbedded) {
      if (submittingRef.current || wizardInFlight || loadingOffices) return

      const officeNum = Number(formData.officeId)
      if (
        !formData.officeId ||
        !Number.isInteger(officeNum) ||
        officeNum <= 0
      ) {
        setFieldError({
          field: 'officeId',
          message: t('configurationWizard.forms.employeeOfficeRequired'),
        })
        officeRef.current?.focus()
        return
      }
      if (!formData.firstname.trim()) {
        setFieldError({
          field: 'firstname',
          message: t('configurationWizard.forms.firstNameRequired'),
        })
        firstNameRef.current?.focus()
        return
      }
      if (!formData.lastname.trim()) {
        setFieldError({
          field: 'lastname',
          message: t('configurationWizard.forms.lastNameRequired'),
        })
        lastNameRef.current?.focus()
        return
      }
      if (
        !(formData.joiningDate instanceof Date) ||
        Number.isNaN(formData.joiningDate.getTime())
      ) {
        setFieldError({
          field: 'joiningDate',
          message: t('configurationWizard.forms.joiningDateRequired'),
        })
        joiningDateRef.current?.focus()
        return
      }
      const payload = buildPayload(true)
      await runWizardEmbeddedSubmit({
        wizard,
        sendRequest: () =>
          new StaffApi(wizard?.getApiConfig?.() ?? getConfiguration()).create3(
            payload
          ),
        isMounted: () => mountedRef.current,
        submittingRef,
        setSubmitting,
        clearErrors: () => {
          setFieldError(null)
          setErrorMessage(null)
          wizard?.onClearStepError?.()
        },
        logLabel: 'Failed to create employee',
        onError: () =>
          setErrorMessage(t('configurationWizard.forms.employeeCreateError')),
      })
      return
    }

    try {
      await staffApi.create3(buildPayload(false))
      navigate('/organization/employees')
    } catch (err) {
      console.error('Failed to create employee', err)
      alert('Failed to create employee')
    }
  }

  const clearError = (
    field?: 'officeId' | 'firstname' | 'lastname' | 'joiningDate'
  ) => {
    if (!isEmbedded) return
    if (field && fieldError?.field === field) {
      setFieldError(null)
    }
    if (errorMessage) {
      setErrorMessage(null)
    }
    wizard?.onClearStepError?.()
  }

  const formCard = (
    <div
      className={
        isEmbedded
          ? 'bg-white dark:bg-zinc-900 rounded-md border p-6 sm:p-8 shadow max-w-2xl'
          : 'bg-white dark:bg-zinc-900 rounded-md border p-8 shadow max-w-2xl mx-auto'
      }
    >
      {!isEmbedded && (
        <h2 className="text-2xl font-semibold mb-6">Create Employee</h2>
      )}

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
        {/* office selection */}
        <div className="space-y-2">
          <AppSelect
            selectLabel={
              isEmbedded
                ? t('configurationWizard.forms.employeeOfficeLabel')
                : 'Office*'
            }
            selectValue={formData.officeId}
            selectPlaceholder={
              isEmbedded
                ? t('configurationWizard.forms.employeeOfficePlaceholder')
                : 'Select Office'
            }
            selectClassname="w-full space-y-2"
            triggerRef={isEmbedded ? officeRef : undefined}
            selectRequired={isEmbedded || undefined}
            selectInvalid={
              isEmbedded ? fieldError?.field === 'officeId' : undefined
            }
            selectDescribedBy={
              isEmbedded && fieldError?.field === 'officeId'
                ? 'employee-office-error'
                : undefined
            }
            selectOnChange={value => {
              clearError('officeId')
              setFormData(prev => ({ ...prev, officeId: value }))
            }}
            selectOptions={offices.map(o => ({
              id: o.id?.toString() ?? '',
              name: o.name ?? '',
            }))}
          />
          <WizardFieldError
            id="employee-office-error"
            show={isEmbedded && fieldError?.field === 'officeId'}
            message={fieldError?.message}
          />
        </div>

        {/* first name */}
        <div className="space-y-2">
          <Label htmlFor="employee-firstname">
            {isEmbedded
              ? t('configurationWizard.forms.firstNameLabel')
              : 'First Name*'}
          </Label>
          <Input
            id="employee-firstname"
            ref={firstNameRef}
            value={formData.firstname}
            required={isEmbedded || undefined}
            aria-required={isEmbedded || undefined}
            aria-invalid={
              isEmbedded ? fieldError?.field === 'firstname' : undefined
            }
            aria-describedby={
              isEmbedded && fieldError?.field === 'firstname'
                ? 'employee-firstname-error'
                : undefined
            }
            onChange={e => {
              clearError('firstname')
              setFormData(prev => ({ ...prev, firstname: e.target.value }))
            }}
          />
          <WizardFieldError
            id="employee-firstname-error"
            show={isEmbedded && fieldError?.field === 'firstname'}
            message={fieldError?.message}
          />
        </div>

        {/* last name */}
        <div className="space-y-2">
          <Label htmlFor="employee-lastname">
            {isEmbedded
              ? t('configurationWizard.forms.lastNameLabel')
              : 'Last Name*'}
          </Label>
          <Input
            id="employee-lastname"
            ref={lastNameRef}
            value={formData.lastname}
            required={isEmbedded || undefined}
            aria-required={isEmbedded || undefined}
            aria-invalid={
              isEmbedded ? fieldError?.field === 'lastname' : undefined
            }
            aria-describedby={
              isEmbedded && fieldError?.field === 'lastname'
                ? 'employee-lastname-error'
                : undefined
            }
            onChange={e => {
              clearError('lastname')
              setFormData(prev => ({ ...prev, lastname: e.target.value }))
            }}
          />
          <WizardFieldError
            id="employee-lastname-error"
            show={isEmbedded && fieldError?.field === 'lastname'}
            message={fieldError?.message}
          />
        </div>

        {/* loan officer checkbox */}
        <div className="flex items-center space-x-3">
          <Checkbox
            id="employee-loan-officer"
            checked={formData.isLoanOfficer}
            onCheckedChange={val =>
              setFormData(prev => ({ ...prev, isLoanOfficer: Boolean(val) }))
            }
          />
          <Label htmlFor="employee-loan-officer" className="text-md">
            {isEmbedded
              ? t('configurationWizard.forms.isLoanOfficerLabel')
              : 'Is Loan Officer'}
          </Label>
        </div>

        {/* mobile number */}
        <div className="space-y-2">
          <Label htmlFor="employee-mobile">
            {isEmbedded
              ? t('configurationWizard.forms.mobileNoLabel')
              : 'Mobile Number for SMS'}
          </Label>
          <Input
            id="employee-mobile"
            value={formData.mobileNo}
            onChange={e =>
              setFormData(prev => ({ ...prev, mobileNo: e.target.value }))
            }
          />
        </div>

        {/* joining date picker */}
        <div className="space-y-2">
          <Label htmlFor="employee-joining-date">
            {isEmbedded
              ? t('configurationWizard.forms.joiningDateLabel')
              : 'Joining Date*'}
          </Label>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                id="employee-joining-date"
                ref={joiningDateRef}
                type="button"
                variant="outline"
                aria-required={isEmbedded || undefined}
                aria-invalid={
                  isEmbedded ? fieldError?.field === 'joiningDate' : undefined
                }
                aria-describedby={
                  isEmbedded && fieldError?.field === 'joiningDate'
                    ? 'employee-joining-date-error'
                    : undefined
                }
                className={cn(
                  'w-full justify-start text-left font-normal',
                  !formData.joiningDate && 'text-muted-foreground'
                )}
              >
                {formData.joiningDate
                  ? employeeDateLocale
                    ? format(formData.joiningDate, 'PPP', {
                        locale: employeeDateLocale,
                      })
                    : format(formData.joiningDate, 'PPP')
                  : isEmbedded
                    ? t('configurationWizard.forms.pickDatePlaceholder')
                    : 'Pick a date'}
                <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                locale={employeeDateLocale}
                selected={formData.joiningDate}
                onSelect={date => {
                  clearError('joiningDate')
                  if (date) {
                    setFormData(prev => ({ ...prev, joiningDate: date }))
                  }
                }}
                initialFocus
              />
            </PopoverContent>
          </Popover>
          <WizardFieldError
            id="employee-joining-date-error"
            show={isEmbedded && fieldError?.field === 'joiningDate'}
            message={fieldError?.message}
          />
        </div>

        {/* action buttons */}
        <div className="flex justify-end gap-4 pt-6">
          <Button
            type="button"
            variant="outline"
            disabled={isEmbedded && submitting}
            onClick={() =>
              isEmbedded
                ? wizard?.onCancel?.()
                : navigate('/organization/employees')
            }
          >
            {isEmbedded ? t('common:actions.cancel') : 'Cancel'}
          </Button>
          <Button
            type="submit"
            disabled={isEmbedded && (isBusy || loadingOffices)}
            className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
          >
            {isEmbedded
              ? isBusy
                ? t('configurationWizard.forms.saving')
                : t('common:actions.submit')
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
      {/* breadcrumbs */}
      <AppBreadCrumbs
        items={[
          { label: 'Home', href: '/home' },
          { label: 'Organization', href: '/organization' },
          { label: 'Employees', href: '/organization/employees' },
          { label: 'Create', current: true },
        ]}
      />

      {formCard}
    </div>
  )
}

export default CreateEmployees
