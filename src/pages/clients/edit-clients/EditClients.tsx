/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import type { RouteSuccessState } from '@/components/custom/route-success-message/RouteSuccessMessage'
import AppSelect from '@/components/custom/select/AppSelect'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { todayInputValue } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import { COUNTRY_CODES } from '@/lib/oidc-user-constants'
import { ClientApi, type PutClientsClientIdRequest } from '@/fineract-api'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  LEGAL_FORM_ENTITY,
  buildClientUpdateRequest,
  createEditClientForm,
  type EditClientData,
  type EditClientForm,
} from './edit-client-form'

const clientApi = new ClientApi(getConfiguration())

/** Clears an optional select; Radix Select cannot select an empty value */
const NONE_OPTION_ID = 'none'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const StaticField = ({
  label,
  value,
}: {
  label: string
  value?: string | number
}) => (
  <div className="w-full md:w-[48%] space-y-2">
    <Label>{label}</Label>
    <div className="w-full rounded-md border border-input px-3 py-2 text-sm bg-muted/40 text-zinc-700 dark:text-zinc-300">
      {value ?? '—'}
    </div>
  </div>
)

const EditClients = () => {
  const navigate = useNavigate()
  const { id } = useParams()
  const { t } = useTranslation('clients')
  const { t: tc } = useTranslation('common')
  const clientId = Number(id)
  const clientPath = `/clients/${clientId}/general`

  const [client, setClient] = useState<EditClientData>()
  const [form, setForm] = useState<EditClientForm>()
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // false once the officer has left the page
  const onPage = useRef(true)
  // counts the forms loaded, so an older save cannot change a newer form
  const shownForm = useRef(0)

  useEffect(() => {
    onPage.current = true
    return () => {
      onPage.current = false
    }
  }, [])

  // template=true also gives the staff, gender and client type options
  useEffect(() => {
    let ignore = false
    shownForm.current += 1
    // the form of another client is never shown or saved for this one
    setClient(undefined)
    setForm(undefined)
    setLoadError(false)
    // an earlier save must not lock this form or show its error on it
    setSaving(false)
    setError(null)
    clientApi
      .retrieveOne11(clientId, true, { params: { template: true } })
      .then(response => {
        if (ignore) return
        const data = response.data as unknown as EditClientData
        setClient(data)
        setForm(createEditClientForm(data))
      })
      .catch(err => {
        console.error('Failed to fetch client', err)
        if (!ignore) setLoadError(true)
      })
    return () => {
      ignore = true
    }
  }, [clientId, reloadKey])

  if (loadError) {
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-4 py-10 text-red-600"
      >
        <p>{t('form.errors.loadFailed')}</p>
        <Button variant="outline" onClick={() => setReloadKey(key => key + 1)}>
          {t('form.retry')}
        </Button>
      </div>
    )
  }

  if (!client || !form) {
    return <div className="text-center py-10">{t('form.loadingClient')}</div>
  }

  const isEntity = client.legalForm?.id === LEGAL_FORM_ENTITY
  const isActive = Boolean(client.active)
  const today = todayInputValue()

  const update = (field: keyof EditClientForm, value: string) => {
    setForm({ ...form, [field]: value })
    setError(null)
  }

  /** Optional selects get a None option, which clears the value */
  const toOptions = (
    options: Array<{ id?: number; name?: string; displayName?: string }> = []
  ) => [
    { id: NONE_OPTION_ID, name: t('form.none') },
    ...options.map(o => ({
      id: o.id ?? 0,
      name: o.name ?? o.displayName ?? '',
    })),
  ]

  const selectProps = (field: keyof EditClientForm) => ({
    selectValue: form[field],
    selectOnChange: (value: string) =>
      update(field, value === NONE_OPTION_ID ? '' : value),
  })

  // the same checks as Create Client, so Fineract does not refuse the save
  const validate = (): string | null => {
    if (isEntity && !form.fullname.trim()) {
      return t('form.errors.entityNameRequired')
    }
    if (!isEntity && (!form.firstname.trim() || !form.lastname.trim())) {
      return t('form.errors.namesRequired')
    }
    if (form.dateOfBirth > today) return t('form.errors.dateOfBirthInFuture')
    const email = form.emailAddress.trim()
    if (email && !EMAIL_PATTERN.test(email)) {
      return t('form.errors.emailInvalid')
    }
    if (!form.submittedOnDate) return t('form.errors.submittedOnRequired')
    if (form.submittedOnDate > today)
      return t('form.errors.submittedOnInFuture')
    if (isActive) {
      if (!form.activationDate) return t('form.errors.activatedOnRequired')
      if (form.activationDate > today) {
        return t('form.errors.activationDateInFuture')
      }
      if (form.activationDate < form.submittedOnDate) {
        return t('form.errors.activationDateBeforeSubmitted')
      }
    }
    return null
  }

  const handleSubmit = async () => {
    const message = validate()
    if (message) {
      setError(message)
      return
    }
    const savedForm = shownForm.current
    setSaving(true)
    setError(null)
    try {
      const request = buildClientUpdateRequest(
        form,
        isEntity,
        isActive,
        client.mobileNo
      )
      await clientApi.update10(
        clientId,
        request as unknown as PutClientsClientIdRequest
      )
      const state: RouteSuccessState = {
        successMessage: t('success.clientUpdated'),
      }
      // another form is on the page now, so it keeps its own state
      if (shownForm.current !== savedForm) return
      // do not take the officer away if they already went to another page
      if (onPage.current) {
        navigate(clientPath, { state })
      } else {
        setSaving(false)
      }
    } catch (err) {
      console.error('Failed to update client', err)
      // the error belongs to the form that was saved, not to a newer one
      if (shownForm.current !== savedForm) return
      setError(datatableErrorMessage(err) ?? t('form.errors.updateFailed'))
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px] text-zinc-800 dark:text-zinc-200">
      <div className="mb-8">
        <AppBreadCrumbs
          items={[
            { label: tc('nav.home'), href: '/home' },
            { label: t('title'), href: '/clients' },
            {
              label: client.displayName ?? t('client'),
              href: clientPath,
            },
            { label: tc('actions.edit'), current: true },
          ]}
        />
      </div>

      <div className="bg-white dark:bg-zinc-900 border rounded-md shadow-sm p-6">
        <h1 className="text-2xl font-semibold mb-10">{t('form.editTitle')}</h1>

        {/* the fields are locked while saving, so a change is not lost */}
        <fieldset disabled={saving} className="flex flex-col gap-8 min-w-0">
          {/* Office, Legal Form and Account No cannot be changed here */}
          <div className="flex flex-wrap gap-6">
            <StaticField
              label={`${t('form.labelOffice')}*`}
              value={client.officeName}
            />
            <StaticField
              label={t('form.labelLegalForm')}
              value={
                isEntity ? t('form.legalFormEntity') : t('form.legalFormPerson')
              }
            />
            <StaticField
              label={t('form.labelAccountNo')}
              value={client.accountNo}
            />
            <div className="w-full md:w-[48%] space-y-2">
              <Label htmlFor="externalId">{t('form.labelExternalId')}</Label>
              <Input
                id="externalId"
                value={form.externalId}
                onChange={e => update('externalId', e.target.value)}
              />
            </div>
          </div>

          {/* an entity has one full name, a person has first, middle and last */}
          <div className="flex flex-wrap gap-6">
            {isEntity ? (
              <div className="w-full md:w-[48%] space-y-2">
                <Label htmlFor="fullname">{t('form.labelFullName')}*</Label>
                <Input
                  id="fullname"
                  value={form.fullname}
                  onChange={e => update('fullname', e.target.value)}
                />
              </div>
            ) : (
              <>
                <div className="w-full md:w-[48%] space-y-2">
                  <Label htmlFor="firstname">{t('form.labelFirstName')}*</Label>
                  <Input
                    id="firstname"
                    value={form.firstname}
                    onChange={e => update('firstname', e.target.value)}
                  />
                </div>
                <div className="w-full md:w-[48%] space-y-2">
                  <Label htmlFor="middlename">
                    {t('form.labelMiddleName')}
                  </Label>
                  <Input
                    id="middlename"
                    value={form.middlename}
                    onChange={e => update('middlename', e.target.value)}
                  />
                </div>
                <div className="w-full md:w-[48%] space-y-2">
                  <Label htmlFor="lastname">{t('form.labelLastName')}*</Label>
                  <Input
                    id="lastname"
                    value={form.lastname}
                    onChange={e => update('lastname', e.target.value)}
                  />
                </div>
              </>
            )}
          </div>

          {/* for an entity this date is its incorporation date, like Angular */}
          <div className="flex flex-wrap gap-6">
            <div className="w-full md:w-[48%] space-y-2">
              <Label htmlFor="dateOfBirth">
                {isEntity
                  ? t('form.labelIncorporationDate')
                  : t('form.labelDateOfBirth')}
              </Label>
              <Input
                id="dateOfBirth"
                type="date"
                max={today}
                value={form.dateOfBirth}
                onChange={e => update('dateOfBirth', e.target.value)}
              />
            </div>
            {!isEntity && (
              <AppSelect
                selectLabel={t('form.labelGender')}
                {...selectProps('genderId')}
                selectPlaceholder={t('form.selectGender')}
                selectOptions={toOptions(client.genderOptions)}
              />
            )}
          </div>

          <div className="flex flex-wrap gap-6 items-end">
            <AppSelect
              selectLabel={t('form.labelStaff')}
              {...selectProps('staffId')}
              selectPlaceholder={t('form.selectStaff')}
              selectOptions={toOptions(Array.from(client.staffOptions ?? []))}
            />
            {/* shown but not editable: Fineract does not save it on update */}
            {!isEntity && (
              <div className="w-full md:w-[48%] flex items-center gap-2">
                <Checkbox id="isStaff" checked={!!client.isStaff} disabled />
                <Label
                  htmlFor="isStaff"
                  className="text-muted-foreground font-normal"
                >
                  {t('form.labelIsStaff')}
                </Label>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-6">
            <div className="w-full md:w-[48%] space-y-2">
              <Label htmlFor="mobileNo">{t('form.labelMobileNo')}</Label>
              {/* the boxes line up at the bottom, under the country label */}
              <div className="flex gap-2 items-end">
                <AppSelect
                  selectLabel={t('form.labelCountryCode')}
                  {...selectProps('mobileCountry')}
                  selectPlaceholder={t('form.labelCountryCode')}
                  selectOptions={[
                    { id: NONE_OPTION_ID, name: t('form.none') },
                    ...COUNTRY_CODES.map(c => ({
                      id: c.key,
                      name: `${c.key} (${c.code})`,
                    })),
                  ]}
                  selectClassname="w-40 shrink-0"
                />
                <Input
                  id="mobileNo"
                  value={form.mobileNo}
                  onChange={e => update('mobileNo', e.target.value)}
                />
              </div>
            </div>
            <div className="w-full md:w-[48%] space-y-2">
              <Label htmlFor="emailAddress">
                {t('form.labelEmailAddress')}
              </Label>
              <Input
                id="emailAddress"
                type="email"
                value={form.emailAddress}
                onChange={e => update('emailAddress', e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6">
            <AppSelect
              selectLabel={t('form.labelClientType')}
              {...selectProps('clientTypeId')}
              selectPlaceholder={t('form.selectClientType')}
              selectOptions={toOptions(client.clientTypeOptions)}
            />
            <AppSelect
              selectLabel={t('form.labelClientClassification')}
              {...selectProps('clientClassificationId')}
              selectPlaceholder={t('form.selectClientClassification')}
              selectOptions={toOptions(client.clientClassificationOptions)}
            />
          </div>

          {/* a pending client gets its activation date from the Activate action */}
          <div className="flex flex-wrap gap-6">
            <div className="w-full md:w-[48%] space-y-2">
              <Label htmlFor="submittedOnDate">
                {t('form.labelSubmittedOn')}*
              </Label>
              <Input
                id="submittedOnDate"
                type="date"
                max={today}
                value={form.submittedOnDate}
                onChange={e => update('submittedOnDate', e.target.value)}
              />
            </div>
            {isActive && (
              <div className="w-full md:w-[48%] space-y-2">
                <Label htmlFor="activationDate">
                  {t('form.labelActivatedOn')}*
                </Label>
                <Input
                  id="activationDate"
                  type="date"
                  min={form.submittedOnDate}
                  max={today}
                  value={form.activationDate}
                  onChange={e => update('activationDate', e.target.value)}
                />
              </div>
            )}
          </div>
        </fieldset>

        {error && (
          <div
            role="alert"
            className="mt-8 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
          >
            {error}
          </div>
        )}

        <div className="flex justify-end gap-3 mt-10">
          <Button
            variant="outline"
            onClick={() => navigate(clientPath)}
            disabled={saving}
          >
            {tc('actions.cancel')}
          </Button>
          <Button onClick={handleSubmit} disabled={saving}>
            {tc('actions.submit')}
          </Button>
        </div>
      </div>
    </div>
  )
}

export default EditClients
