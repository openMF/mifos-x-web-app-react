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
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { OfficesApi } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { inputToFineractDate } from '@/lib/date-utils'
import AppSelect from '@/components/custom/select/AppSelect'
import { runWizardEmbeddedSubmit } from '@/pages/configuration-wizard/maker-checker'
import type { WizardFormCallbacks } from '@/pages/configuration-wizard/types'
import { useWizardOffices } from '@/pages/configuration-wizard/use-wizard-offices'
import {
  WizardFieldError,
  WizardOfficesFormStatus,
} from '@/pages/configuration-wizard/WizardFormFeedback'

const officesApi = new OfficesApi(getConfiguration())

interface CreateOfficesProps {
  wizard?: WizardFormCallbacks
}

const CreateOffices = ({ wizard }: CreateOfficesProps = {}) => {
  const { t } = useTranslation(['organization', 'common'])
  const navigate = useNavigate()
  const isEmbedded = Boolean(wizard?.embedded)
  const { offices, loadingOffices, mountedRef } = useWizardOffices(
    wizard,
    officesApi
  )
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<{
    field: 'officeName' | 'parentOffice' | 'openedOn'
    message: string
  } | null>(null)
  const submittingRef = useRef(false)
  const officeNameRef = useRef<HTMLInputElement>(null)
  const parentOfficeRef = useRef<HTMLButtonElement>(null)
  const openedOnRef = useRef<HTMLInputElement>(null)
  const wizardInFlight = Boolean(isEmbedded && wizard?.inFlight)
  const isBusy = submitting || wizardInFlight

  // form state
  const [formData, setFormData] = useState({
    officeName: '',
    parentOffice: '',
    openedOn: '',
    externalId: '',
  })

  // format input date to "dd MMMM yyyy"
  const formattedDate = inputToFineractDate(formData.openedOn)

  const buildPayload = (trimmed: boolean) => ({
    name: trimmed ? formData.officeName.trim() : formData.officeName,
    parentId: Number(formData.parentOffice),
    openingDate: formattedDate,
    externalId: trimmed ? formData.externalId.trim() : formData.externalId,
    locale: 'en',
    dateFormat: 'dd MMMM yyyy',
  })

  const handleChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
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

  // submit new office
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (isEmbedded) {
      if (submittingRef.current || wizardInFlight || loadingOffices) return
      if (!formData.officeName.trim()) {
        setFieldError({
          field: 'officeName',
          message: t('configurationWizard.forms.officeNameRequired'),
        })
        officeNameRef.current?.focus()
        return
      }
      if (!formData.parentOffice) {
        setFieldError({
          field: 'parentOffice',
          message: t('configurationWizard.forms.parentOfficeRequired'),
        })
        parentOfficeRef.current?.focus()
        return
      }
      if (!formData.openedOn) {
        setFieldError({
          field: 'openedOn',
          message: t('configurationWizard.forms.openedOnRequired'),
        })
        openedOnRef.current?.focus()
        return
      }
      const payload = buildPayload(true)
      await runWizardEmbeddedSubmit({
        wizard,
        sendRequest: () =>
          new OfficesApi(
            wizard?.getApiConfig?.() ?? getConfiguration()
          ).createOffice(payload),
        isMounted: () => mountedRef.current,
        submittingRef,
        setSubmitting,
        clearErrors: () => {
          setFieldError(null)
          setErrorMessage(null)
          wizard?.onClearStepError?.()
        },
        logLabel: 'Failed to create office',
        onError: () =>
          setErrorMessage(t('configurationWizard.forms.officeCreateError')),
      })
      return
    }

    if (!formData.officeName || !formData.openedOn || !formData.parentOffice) {
      alert('Please fill all required fields.')
      return
    }

    try {
      await officesApi.createOffice(buildPayload(false))
      alert('Office created successfully!')
      navigate('/organization/offices')
    } catch (err) {
      console.error('Failed to create office', err)
      alert('Failed to create office')
    }
  }

  const formCard = (
    <div
      className={
        isEmbedded
          ? 'bg-white dark:bg-zinc-900 rounded-md border p-6 sm:p-8 shadow max-w-xl'
          : 'bg-white dark:bg-zinc-900 rounded-md border p-8 shadow max-w-xl mx-auto'
      }
    >
      {!isEmbedded && (
        <h2 className="text-2xl font-semibold mb-6">Create Office</h2>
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
        {/* Office Name */}
        <div className="w-full space-y-2">
          <Label htmlFor="office-name">
            {isEmbedded
              ? t('configurationWizard.forms.officeNameLabel')
              : 'Office Name*'}
          </Label>
          <Input
            id="office-name"
            ref={officeNameRef}
            value={formData.officeName}
            onChange={e => handleChange('officeName', e.target.value)}
            required
            aria-required={isEmbedded || undefined}
            aria-invalid={
              isEmbedded ? fieldError?.field === 'officeName' : undefined
            }
            aria-describedby={
              isEmbedded && fieldError?.field === 'officeName'
                ? 'office-name-error'
                : undefined
            }
          />
          <WizardFieldError
            id="office-name-error"
            show={isEmbedded && fieldError?.field === 'officeName'}
            message={fieldError?.message}
          />
        </div>

        {/* Parent Office Select */}
        <div className="w-full space-y-2">
          <AppSelect
            selectLabel={
              isEmbedded
                ? t('configurationWizard.forms.parentOfficeLabel')
                : 'Parent Office*'
            }
            selectPlaceholder={
              isEmbedded
                ? t('configurationWizard.forms.parentOfficePlaceholder')
                : 'Select Parent Office'
            }
            selectValue={formData.parentOffice}
            selectOnChange={val => handleChange('parentOffice', val)}
            selectClassname="w-full space-y-2"
            triggerRef={isEmbedded ? parentOfficeRef : undefined}
            selectRequired={isEmbedded || undefined}
            selectInvalid={
              isEmbedded ? fieldError?.field === 'parentOffice' : undefined
            }
            selectDescribedBy={
              isEmbedded && fieldError?.field === 'parentOffice'
                ? 'parent-office-error'
                : undefined
            }
            selectOptions={offices.map(o => ({
              id: o.id?.toString() || '',
              name: o.name || '',
            }))}
          />
          <WizardFieldError
            id="parent-office-error"
            show={isEmbedded && fieldError?.field === 'parentOffice'}
            message={fieldError?.message}
          />
        </div>

        {/* Opened On */}
        <div className="w-full space-y-2">
          <Label htmlFor="office-opened-on">
            {isEmbedded
              ? t('configurationWizard.forms.openedOnLabel')
              : 'Opened On*'}
          </Label>
          <Input
            id="office-opened-on"
            ref={openedOnRef}
            type="date"
            value={formData.openedOn}
            onChange={e => handleChange('openedOn', e.target.value)}
            required
            aria-required={isEmbedded || undefined}
            aria-invalid={
              isEmbedded ? fieldError?.field === 'openedOn' : undefined
            }
            aria-describedby={
              isEmbedded && fieldError?.field === 'openedOn'
                ? 'office-opened-on-error'
                : undefined
            }
          />
          <WizardFieldError
            id="office-opened-on-error"
            show={isEmbedded && fieldError?.field === 'openedOn'}
            message={fieldError?.message}
          />
        </div>

        {/* External ID */}
        <div className="w-full space-y-2">
          <Label htmlFor="office-external-id">
            {isEmbedded
              ? t('configurationWizard.forms.externalIdOptional')
              : 'External ID*'}
          </Label>
          <Input
            id="office-external-id"
            type="text"
            value={formData.externalId}
            onChange={e => handleChange('externalId', e.target.value)}
            required={!isEmbedded}
          />
        </div>

        {/* Action Buttons */}
        <div className="flex justify-center gap-4 pt-6">
          <Button
            type="button"
            variant="outline"
            disabled={isEmbedded && submitting}
            onClick={() =>
              isEmbedded
                ? wizard?.onCancel?.()
                : navigate('/organization/offices')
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
      <AppBreadCrumbs
        items={[
          { label: 'Home', href: '/home' },
          { label: 'Organization', href: '/organization' },
          { label: 'Offices', href: '/organization/offices' },
          { label: 'Create Office', current: true },
        ]}
      />

      {formCard}
    </div>
  )
}

export default CreateOffices
