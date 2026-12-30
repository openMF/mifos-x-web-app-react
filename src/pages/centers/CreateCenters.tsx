/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import AppSelect from '@/components/custom/select/AppSelect'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useTranslation } from 'react-i18next'
import { Trash2 } from 'lucide-react'

import { getConfiguration } from '@/lib/fineract-openapi'
import { inputToFineractDate } from '@/lib/date-utils'
import {
  CentersApi,
  GroupsApi,
  OfficesApi,
  type GetCentersStaffOptions,
  type GetOfficesResponse,
  type PostCentersRequest,
} from '@/fineract-api'

// API instances
const centersApi = new CentersApi(getConfiguration())
const officesApi = new OfficesApi(getConfiguration())
const groupsApi = new GroupsApi(getConfiguration())

/** The fields this page reads; the generated types do not describe them. */
type GroupOption = { id: number; name: string }

const CreateCenters = () => {
  const navigate = useNavigate()
  const { t } = useTranslation('centers')
  const { t: tc } = useTranslation('common')

  // Dropdown data
  const [offices, setOffices] = useState<GetOfficesResponse[]>([])
  const [staff, setStaff] = useState<GetCentersStaffOptions[]>([])
  const [staffFailed, setStaffFailed] = useState(false)
  const [groups, setGroups] = useState<GroupOption[]>([])
  const [groupsFailed, setGroupsFailed] = useState(false)
  const [selectedGroups, setSelectedGroups] = useState<GroupOption[]>([])

  // Form state; the dates are kept as the date inputs' yyyy-MM-dd values
  const [formData, setFormData] = useState({
    name: '',
    officeId: '',
    staffId: '',
    active: false,
    externalId: '',
    submittedOnDate: '',
    activationDate: '',
    dateFormat: 'dd MMMM yyyy',
    locale: 'en',
  })

  // Fetch offices on mount
  useEffect(() => {
    const fetchOffices = async () => {
      try {
        const res = await officesApi.retrieveOffices()
        setOffices(Array.from(res.data ?? []))
      } catch (err) {
        console.error('Failed to fetch offices', err)
      }
    }

    fetchOffices()
  }, [])

  // Fetch the staff and groups of the picked office
  useEffect(() => {
    if (!formData.officeId) return
    const officeId = Number(formData.officeId)
    // A late answer for an office picked earlier is ignored.
    let active = true

    const fetchStaff = async () => {
      try {
        const res = await centersApi.retrieveTemplate6(
          undefined,
          officeId,
          true
        )
        // Fineract leaves staffOptions out when the office has no staff.
        if (active) setStaff(Array.from(res.data.staffOptions ?? []))
      } catch (err) {
        console.error('Failed to fetch staff', err)
        if (active) setStaffFailed(true)
      }
    }

    const fetchGroups = async () => {
      try {
        // orphansOnly leaves out groups that already belong to a center.
        const res = await groupsApi.retrieveAll24(
          officeId,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          'name',
          'ASC',
          true
        )
        // Without paging Fineract answers with a plain list.
        if (active) setGroups(res.data as unknown as GroupOption[])
      } catch (err) {
        console.error('Failed to fetch groups', err)
        if (active) setGroupsFailed(true)
      }
    }

    void fetchStaff()
    void fetchGroups()

    return () => {
      active = false
    }
  }, [formData.officeId])

  // Staff and groups belong to an office, so a new office clears them.
  const handleOfficeChange = (officeId: string) => {
    setFormData(prev => ({ ...prev, officeId, staffId: '' }))
    setStaff([])
    setStaffFailed(false)
    setGroups([])
    setGroupsFailed(false)
    setSelectedGroups([])
  }

  const addGroup = (id: string) => {
    const group = groups.find(g => String(g.id) === id)
    if (group) setSelectedGroups(prev => [...prev, group])
  }

  // Submit handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      // PostCentersRequest only has name, officeId and active (ISSUES.md)
      const request: PostCentersRequest & {
        submittedOnDate?: string
        activationDate?: string
        groupMembers: number[]
      } = {
        ...formData,
        officeId: Number(formData.officeId),
        active: formData.active,
        submittedOnDate: inputToFineractDate(formData.submittedOnDate),
        activationDate: inputToFineractDate(formData.activationDate),
        groupMembers: selectedGroups.map(group => group.id),
      }
      await centersApi.create7(request)
      navigate('/centers')
    } catch (err) {
      console.error('Failed to create center', err)
      alert(t('create.errorCreate'))
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      {/* Breadcrumbs */}
      <AppBreadCrumbs
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/centers' },
          { label: t('create.heading'), current: true },
        ]}
      />

      {/* Form card */}
      <div className="bg-white dark:bg-zinc-900 rounded-md border p-8 shadow max-w-2xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">{t('create.heading')}</h2>

        <form className="space-y-6" onSubmit={handleSubmit}>
          {/* Center Name */}
          <div className="space-y-2">
            <Label>{t('create.labelName')}</Label>
            <Input
              value={formData.name}
              onChange={e =>
                setFormData(prev => ({ ...prev, name: e.target.value }))
              }
              required
            />
          </div>

          {/* Office select */}
          <AppSelect
            selectLabel={t('create.labelOffice')}
            selectValue={formData.officeId}
            selectPlaceholder={t('create.selectOffice')}
            selectClassname="w-full space-y-2"
            selectOnChange={handleOfficeChange}
            selectOptions={offices.map(o => ({
              id: o.id?.toString() ?? '',
              name: o.name ?? '',
            }))}
          />

          {/* Staff select */}
          <AppSelect
            selectLabel={t('create.labelStaff')}
            selectValue={formData.staffId}
            selectPlaceholder={t('create.selectStaff')}
            selectClassname="w-full space-y-2"
            selectOnChange={value =>
              setFormData(prev => ({ ...prev, staffId: value }))
            }
            selectOptions={staff.map(s => ({
              id: s.id?.toString() ?? '',
              name: s.displayName ?? '',
            }))}
            selectEmptyMessage={
              staffFailed ? t('create.errorLoadStaff') : undefined
            }
            disabled={!formData.officeId}
          />

          {/* Active toggle */}
          <div className="flex items-center space-x-3">
            <Checkbox
              checked={formData.active}
              onCheckedChange={val =>
                setFormData(prev => ({ ...prev, active: Boolean(val) }))
              }
            />
            <Label className="text-md">{t('create.labelActive')}</Label>
          </div>

          {/* Activation date */}
          {formData.active && (
            <div className="space-y-2">
              <Label>{t('create.labelActivationDate')}</Label>
              <Input
                type="date"
                value={formData.activationDate}
                onChange={e =>
                  setFormData(prev => ({
                    ...prev,
                    activationDate: e.target.value,
                  }))
                }
              />
            </div>
          )}

          {/* External ID */}
          <div className="space-y-2">
            <Label>{t('create.labelExternalId')}</Label>
            <Input
              value={formData.externalId}
              onChange={e =>
                setFormData(prev => ({ ...prev, externalId: e.target.value }))
              }
            />
          </div>

          {/* Submitted On date */}
          <div className="space-y-2">
            <Label>{t('create.labelSubmittedOn')}</Label>
            <Input
              type="date"
              value={formData.submittedOnDate}
              onChange={e =>
                setFormData(prev => ({
                  ...prev,
                  submittedOnDate: e.target.value,
                }))
              }
              required
            />
          </div>

          {/* Groups: picking one adds it to the list below */}
          <AppSelect
            selectLabel={t('create.labelGroups')}
            selectValue=""
            selectPlaceholder={t('create.selectGroup')}
            selectClassname="w-full space-y-2"
            selectOnChange={addGroup}
            selectOptions={groups.filter(
              group => !selectedGroups.some(g => g.id === group.id)
            )}
            selectEmptyMessage={
              groupsFailed ? t('create.errorLoadGroups') : undefined
            }
            disabled={!formData.officeId}
          />

          {selectedGroups.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-medium">
                {t('create.selectedGroups')}
              </h3>
              <ul className="divide-y rounded-md border">
                {selectedGroups.map(group => (
                  <li
                    key={group.id}
                    className="flex items-center justify-between gap-3 px-4 py-2"
                  >
                    <span className="min-w-0 break-words">{group.name}</span>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={t('create.removeGroup', { name: group.name })}
                      onClick={() =>
                        setSelectedGroups(prev =>
                          prev.filter(g => g.id !== group.id)
                        )
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex justify-end gap-4 pt-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate('/centers')}
            >
              {tc('actions.cancel')}
            </Button>
            <Button
              type="submit"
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

export default CreateCenters
