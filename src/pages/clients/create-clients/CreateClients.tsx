/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import ClientGeneralStep from './create-clients-stepper/ClientGeneralStep'
import ClientFamilyMembersStep from './create-clients-stepper/ClientFamilyMembersStep'
import ClientAddressStep from './create-clients-stepper/ClientAddressStep'
import type { AddressFieldConfigStatus } from './create-clients-stepper/client-form'
import ClientDatatableStep from './create-clients-stepper/ClientDatatableStep'
import ClientPreviewStep from './create-clients-stepper/ClientPreviewStep'
import {
  buildClientRequest,
  datatablesForLegalForm,
  validateAddresses,
  validateDatatable,
  validateGeneral,
} from './create-clients-stepper/client-form'
import { todayInputValue } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import { buildInitialDatatableValues } from '@/lib/datatable-entry-values'
import { formatDatatableLabel } from '@/lib/datatables-api'
import type { DatatableValues } from '@/lib/datatable-entry-values'
import { ClientApi, EntityFieldConfigurationApi } from '@/fineract-api'
import type {
  AddressFieldConfiguration,
  ClientAddressInput,
  ClientFamilyMemberInput,
  ClientFormState,
  ExtendedClientTemplate,
} from '@/pages/clients/types'
import { useEffect, useMemo, useState } from 'react'
import MultiStepForm, {
  type MultiStepFormStep,
} from '@/components/custom/multi-step-form/MultiStepForm'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { RouteSuccessState } from '@/components/custom/route-success-message/RouteSuccessMessage'
import type { AxiosError } from 'axios'

const clientApi = new ClientApi(getConfiguration())
const fieldConfigurationApi = new EntityFieldConfigurationApi(
  getConfiguration()
)

type ClientApiErrorResponse = {
  defaultUserMessage?: string
  errors?: Array<{
    defaultUserMessage?: string
  }>
}

const getClientErrorMessage = (error: unknown, fallback: string) => {
  const axiosError = error as AxiosError<ClientApiErrorResponse>
  const responseData = axiosError.response?.data

  return (
    responseData?.errors?.[0]?.defaultUserMessage ||
    responseData?.defaultUserMessage ||
    fallback
  )
}

const CreateClients = () => {
  const navigate = useNavigate()
  const { t } = useTranslation('clients')
  const { t: tc } = useTranslation('common')
  const [clientTemplate, setClientTemplate] = useState<ExtendedClientTemplate>()
  const [addressFieldConfig, setAddressFieldConfig] = useState<
    AddressFieldConfiguration[]
  >([])
  const [addressFieldConfigStatus, setAddressFieldConfigStatus] =
    useState<AddressFieldConfigStatus>('loading')
  /** Bumped by Retry to load the address field configuration again */
  const [addressFieldConfigAttempt, setAddressFieldConfigAttempt] = useState(0)
  const [familyMembers, setFamilyMembers] = useState<ClientFamilyMemberInput[]>(
    []
  )
  const [addresses, setAddresses] = useState<ClientAddressInput[]>([])
  /** Each data table's entry, by registered table name */
  const [datatableValues, setDatatableValues] = useState<
    Record<string, DatatableValues>
  >({})

  const [formData, setFormData] = useState<ClientFormState>({
    legalFormId: 1,
    active: false,
    // Fineract requires it and the Angular app defaults it to today
    submittedOnDate: todayInputValue(),
  })

  // Fetch the template, and refetch it when the office changes so the Staff
  // dropdown lists that office's staff (Fineract only returns staffOptions
  // for a given officeId)
  useEffect(() => {
    // Drop the previous office's staff while the new list loads, and ignore a
    // late response for an office the user has already moved away from
    let stale = false
    setClientTemplate(prev =>
      prev ? { ...prev, staffOptions: undefined } : prev
    )
    const fetchTemplate = async () => {
      try {
        const response = await clientApi.retrieveTemplate5(
          formData.officeId,
          undefined,
          formData.officeId ? true : undefined
        )
        if (stale) return
        // The generated type lacks the option lists the API returns
        setClientTemplate(response.data as ExtendedClientTemplate)
      } catch (err) {
        console.log('Failed to fetch initial data: ', err)
      }
    }
    fetchTemplate()
    return () => {
      stale = true
    }
  }, [formData.officeId])

  const isAddressEnabled = !!clientTemplate?.isAddressEnabled

  // Which address fields to show, from Admin > System > Address configuration.
  // Until it loads the Add Address dialog would have no fields, so the step
  // waits for it and offers a retry when it fails
  useEffect(() => {
    if (!isAddressEnabled) return
    let stale = false
    setAddressFieldConfigStatus('loading')
    fieldConfigurationApi
      .getAddresses('ADDRESS')
      .then(response => {
        if (stale) return
        setAddressFieldConfig(
          (response.data ?? []) as unknown as AddressFieldConfiguration[]
        )
        setAddressFieldConfigStatus('loaded')
      })
      .catch(err => {
        if (stale) return
        console.error('Failed to load address fields', err)
        setAddressFieldConfigStatus('error')
      })
    return () => {
      stale = true
    }
  }, [isAddressEnabled, addressFieldConfigAttempt])

  // A data table is set up for a Person or an Entity, so the legal form
  // decides which ones are filled in
  const datatables = useMemo(
    () =>
      datatablesForLegalForm(clientTemplate?.datatables, formData.legalFormId),
    [clientTemplate?.datatables, formData.legalFormId]
  )

  // Give each table its blank entry the first time it shows
  useEffect(() => {
    setDatatableValues(current => {
      const missing = datatables.filter(
        d => d.registeredTableName && !current[d.registeredTableName]
      )
      if (missing.length === 0) return current
      const next = { ...current }
      for (const datatable of missing) {
        next[datatable.registeredTableName as string] =
          buildInitialDatatableValues(datatable.columnHeaderData ?? [])
      }
      return next
    })
  }, [datatables])

  const handleSubmit = async () => {
    try {
      const response = await clientApi.create6(
        buildClientRequest({
          form: formData,
          familyMembers,
          addresses: isAddressEnabled ? addresses : undefined,
          datatables,
          datatableValues,
        })
      )
      // Land on the new client rather than the list, which hides a pending
      // client, and carry a message so the create is confirmed either way
      const clientId = response.data?.clientId ?? response.data?.resourceId
      const state: RouteSuccessState = {
        successMessage: t('success.clientCreated'),
      }
      navigate(clientId ? `/clients/${clientId}` : '/clients', { state })
    } catch (error) {
      // Surfaced by the stepper, which shows the message above the buttons
      throw new Error(
        getClientErrorMessage(error, t('form.errors.createFailed'))
      )
    }
  }

  if (!clientTemplate) {
    return <div className="text-center py-10">{t('form.loadingTemplate')}</div>
  }

  // The steps of the Angular web app: General, Family Members, Address (when
  // turned on), one per client data table, and Preview
  const steps: MultiStepFormStep[] = [
    {
      id: 'general',
      title: t('form.stepGeneral'),
      validate: () => validateGeneral(formData, t),
      component: (
        <ClientGeneralStep
          formData={formData}
          onChange={setFormData}
          template={clientTemplate}
        />
      ),
    },
    {
      id: 'family-members',
      title: t('familyMembers.heading'),
      component: (
        <ClientFamilyMembersStep
          members={familyMembers}
          onChange={setFamilyMembers}
          options={clientTemplate.familyMemberOptions}
        />
      ),
    },
    ...(isAddressEnabled
      ? [
          {
            id: 'address',
            title: t('view.tabs.address'),
            validate: () =>
              validateAddresses(addresses, addressFieldConfigStatus, t),
            component: (
              <ClientAddressStep
                addresses={addresses}
                onChange={setAddresses}
                template={clientTemplate.address?.[0]}
                fieldConfig={addressFieldConfig}
                fieldConfigStatus={addressFieldConfigStatus}
                onRetryFieldConfig={() =>
                  setAddressFieldConfigAttempt(attempt => attempt + 1)
                }
              />
            ),
          },
        ]
      : []),
    ...datatables.map(datatable => {
      const name = datatable.registeredTableName ?? ''
      const values = datatableValues[name] ?? {}
      return {
        id: `datatable:${name}`,
        title: formatDatatableLabel(name),
        validate: () => validateDatatable(datatable, values, t),
        component: (
          <ClientDatatableStep
            datatable={datatable}
            values={values}
            onChange={next =>
              setDatatableValues(current => ({ ...current, [name]: next }))
            }
          />
        ),
      }
    }),
    {
      id: 'preview',
      title: t('form.stepPreview'),
      component: (
        <ClientPreviewStep
          form={formData}
          familyMembers={familyMembers}
          addresses={isAddressEnabled ? addresses : undefined}
          template={clientTemplate}
        />
      ),
    },
  ]

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px] text-zinc-800 dark:text-zinc-200">
      <div className="mb-8">
        <AppBreadCrumbs
          items={[
            { label: tc('nav.home'), href: '/home' },
            { label: t('title'), href: '/clients' },
            { label: t('form.createTitle'), current: true },
          ]}
        />
      </div>

      <div className="bg-white dark:bg-zinc-900 border rounded-md shadow-sm p-6">
        <h1 className="text-2xl font-semibold mb-10">
          {t('form.createTitle')}
        </h1>
        <MultiStepForm
          prefix={t('client')}
          steps={steps}
          onSubmit={handleSubmit}
          onCancel={() => navigate('/clients')}
        />
      </div>
    </div>
  )
}

export default CreateClients
