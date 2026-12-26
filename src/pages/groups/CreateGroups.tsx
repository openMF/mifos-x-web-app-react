/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@radix-ui/react-checkbox'

import {
  CentersApi,
  GroupsApi,
  OfficesApi,
  StaffApi,
  type GetOfficesResponse,
  type PostGroupsRequest,
  type StaffData,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { useTranslation } from 'react-i18next'

const centersApi = new CentersApi(getConfiguration())
const groupsApi = new GroupsApi(getConfiguration())
const officesApi = new OfficesApi(getConfiguration())
const staffApi = new StaffApi(getConfiguration())

/** The center a group is being created for. */
type ParentCenter = {
  id?: number
  name?: string
  officeId?: number
}

const CreateGroups = () => {
  const navigate = useNavigate()
  const { t } = useTranslation('groups')
  const { t: tc } = useTranslation('common')

  // Set when the center's Add Group menu item opened the page.
  const [searchParams] = useSearchParams()
  const requestedId = Number(searchParams.get('centerId'))
  const centerId =
    Number.isInteger(requestedId) && requestedId > 0 ? requestedId : undefined
  const [loadedCenter, setLoadedCenter] = useState<ParentCenter>()
  const [centerFailed, setCenterFailed] = useState(false)
  const center = loadedCenter?.id === centerId ? loadedCenter : undefined
  const exitPath = centerId ? `/centers/${centerId}/general` : '/groups'

  const [offices, setOffices] = useState<GetOfficesResponse[]>([])
  const [staff, setStaff] = useState<StaffData[]>([])

  const [formData, setFormData] = useState({
    name: '',
    officeId: '',
    staffId: '',
    active: false,
    externalId: '',
    submittedOnDate: '',
    activationDate: '',
  })

  // A center's group always belongs to the center's office. It is read from the
  // center, not kept in the form: the office select empties a form value whose
  // option has not loaded yet.
  const officeId = centerId ? String(center?.officeId ?? '') : formData.officeId

  // get offices once
  useEffect(() => {
    ;(async () => {
      try {
        const officeRes = await officesApi.retrieveOffices()
        setOffices(officeRes.data ?? [])
      } catch (e) {
        console.error(e)
      }
    })()
  }, [])

  useEffect(() => {
    if (!centerId) return
    let active = true
    ;(async () => {
      try {
        const res = await centersApi.retrieveOne14(centerId)
        if (active) setLoadedCenter(res.data as ParentCenter)
      } catch (e) {
        console.error('Failed to load center', e)
        if (active) setCenterFailed(true)
      }
    })()
    return () => {
      active = false
      setCenterFailed(false)
    }
  }, [centerId])

  // get staff whenever office changes
  useEffect(() => {
    ;(async () => {
      try {
        setStaff([])
        if (!officeId) return
        const res = await staffApi.retrieveAll16(Number(officeId))
        setStaff(Array.from(res.data ?? []))
      } catch (e) {
        console.error(e)
      }
    })()
  }, [officeId])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    // The save shortcut submits without the button, so check here as well.
    if (centerId && !center) return
    try {
      // centerId is accepted by Fineract but missing from the generated type.
      const request: PostGroupsRequest & { centerId?: number } = {
        name: formData.name,
        officeId: Number(officeId),
        // staffId: formData.staffId,
        active: formData.active,
        // externalId: formData.externalId || undefined,
        // submittedOnDate: formData.submittedOnDate || undefined,
        // activationDate:
        //   formData.active && formData.activationDate
        //     ? formData.activationDate
        //     : undefined,
        ...(centerId ? { centerId } : {}),
      }
      const res = await groupsApi.create8(request)
      const groupId = centerId ? res.data?.groupId : undefined
      navigate(groupId ? `/groups/${groupId}/general` : exitPath)
    } catch (e) {
      console.error('Failed to create group', e)
      alert(t('create.errorCreate'))
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        items={[
          { label: tc('nav.home'), href: '/home' },
          ...(centerId
            ? [
                { label: t('title', { ns: 'centers' }), href: '/centers' },
                {
                  label: center?.name ?? String(centerId),
                  href: exitPath,
                  literal: true,
                },
              ]
            : [{ label: t('title'), href: '/groups' }]),
          { label: t('create.heading'), current: true },
        ]}
      />
      <div className="bg-white dark:bg-zinc-900 rounded-md border p-8 shadow max-w-2xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">{t('create.heading')}</h2>

        <form className="space-y-6" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <Label>{t('create.labelName')}</Label>
            <Input
              value={formData.name}
              onChange={e => setFormData(p => ({ ...p, name: e.target.value }))}
              required
            />
          </div>

          {centerId && (
            <div className="space-y-2">
              <Label htmlFor="group-center">{t('create.labelCenter')}</Label>
              <Input id="group-center" value={center?.name ?? ''} readOnly />
            </div>
          )}

          {centerFailed && (
            <div role="alert" className="text-sm text-red-500">
              {t('assignStaff.errors.failedFetchCenter', { ns: 'centers' })}
            </div>
          )}

          <AppSelect
            disabled={Boolean(centerId)}
            selectLabel={t('create.labelOffice')}
            selectValue={officeId}
            selectPlaceholder={t('create.selectOffice')}
            selectClassname="w-full space-y-2"
            selectOnChange={value =>
              setFormData(p => ({ ...p, officeId: value, staffId: '' }))
            }
            selectOptions={offices.map(o => ({
              id: o.id?.toString() ?? '',
              name: o.name ?? '',
            }))}
          />

          <AppSelect
            selectLabel={t('create.labelStaff')}
            selectValue={formData.staffId}
            selectPlaceholder={t('create.selectStaff')}
            selectClassname="w-full space-y-2"
            selectOnChange={value =>
              setFormData(p => ({ ...p, staffId: value }))
            }
            selectOptions={staff.map(s => ({
              id: s.id?.toString() ?? '',
              name: s.displayName ?? '',
            }))}
          />

          <div className="flex items-center space-x-3">
            <Checkbox
              checked={formData.active}
              onCheckedChange={v =>
                setFormData(p => ({ ...p, active: Boolean(v) }))
              }
            />
            <Label className="text-md">{t('create.labelActive')}</Label>
          </div>

          {formData.active && (
            <div className="space-y-2">
              <Label>{t('create.labelActivationDate')}</Label>
              <Input
                type="date"
                value={formData.activationDate}
                onChange={e =>
                  setFormData(p => ({ ...p, activationDate: e.target.value }))
                }
              />
            </div>
          )}

          <div className="space-y-2">
            <Label>{t('create.labelExternalId')}</Label>
            <Input
              value={formData.externalId}
              onChange={e =>
                setFormData(p => ({ ...p, externalId: e.target.value }))
              }
            />
          </div>

          <div className="space-y-2">
            <Label>{t('create.labelSubmittedOn')}</Label>
            <Input
              type="date"
              value={formData.submittedOnDate}
              onChange={e =>
                setFormData(p => ({ ...p, submittedOnDate: e.target.value }))
              }
              required
            />
          </div>

          <div className="flex justify-end gap-4 pt-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate(exitPath)}
            >
              {tc('actions.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={Boolean(centerId) && !center}
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
            >
              {tc('actions.submit')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default CreateGroups
