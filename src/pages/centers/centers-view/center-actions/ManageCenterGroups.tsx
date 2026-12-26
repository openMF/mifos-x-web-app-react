/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useId, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CentersApi, GroupsApi } from '@/fineract-api'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { usePermissions } from '@/hooks/use-permissions'
import fineract from '@/lib/axios'
import { getConfiguration } from '@/lib/fineract-openapi'
import { getFineractErrorMessage } from '@/lib/password-renewal'

const centersApi = new CentersApi(getConfiguration())
const groupsApi = new GroupsApi(getConfiguration())

const SEARCH_MIN_LENGTH = 2
const SEARCH_DELAY_MS = 300

/** The fields this page reads; the generated types do not describe them. */
type GroupSummary = {
  id: number
  name: string
  officeName?: string
}

type CenterWithGroups = {
  name?: string
  officeId?: number
  groupMembers?: GroupSummary[]
}

type GroupCommand = 'associateGroups' | 'disassociateGroups'

const CenterGroups = ({ id }: { id: string }) => {
  const centerId = Number(id)
  const navigate = useNavigate()
  const { t } = useTranslation('centers')
  const { t: tc } = useTranslation('common')
  const { can } = usePermissions()
  const searchId = useId()

  const [center, setCenter] = useState<CenterWithGroups>()
  const [loadFailed, setLoadFailed] = useState(false)
  // Raised after every change, so the members shown are the server's.
  const [version, setVersion] = useState(0)

  const [search, setSearch] = useState('')
  const [results, setResults] = useState<GroupSummary[]>([])
  const [selected, setSelected] = useState<GroupSummary>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const term = useDebouncedValue(search.trim(), SEARCH_DELAY_MS)

  useEffect(() => {
    let active = true

    const loadCenter = async () => {
      try {
        const res = await centersApi.retrieveOne14(centerId, undefined, {
          params: { associations: 'groupMembers' },
        })
        if (!active) return
        setCenter(res.data as CenterWithGroups)
        setLoadFailed(false)
      } catch (e) {
        console.error('Failed to load center', e)
        if (active) setLoadFailed(true)
      }
    }

    void loadCenter()

    return () => {
      active = false
    }
  }, [centerId, version])

  const officeId = center?.officeId

  useEffect(() => {
    let active = true

    const searchGroups = async () => {
      if (term.length < SEARCH_MIN_LENGTH || !officeId) {
        setResults([])
        return
      }

      try {
        // orphansOnly leaves out groups that already belong to a center.
        const res = await groupsApi.retrieveAll24(
          officeId,
          undefined,
          undefined,
          term,
          undefined,
          undefined,
          undefined,
          undefined,
          'name',
          'ASC',
          true
        )
        // Without paging Fineract answers with a plain list.
        if (active) setResults(res.data as unknown as GroupSummary[])
      } catch (e) {
        console.error('Group search failed', e)
      }
    }

    void searchGroups()

    return () => {
      active = false
    }
    // version: a group just removed can be found again.
  }, [term, officeId, version])

  const changeMembership = async (command: GroupCommand, groupId: number) => {
    setBusy(true)
    setError(undefined)
    try {
      // The generated request type has no groupMembers field.
      await fineract.post(`/v1/centers/${centerId}?command=${command}`, {
        groupMembers: [groupId],
      })
      setVersion(current => current + 1)
      return true
    } catch (e) {
      console.error(`Failed to ${command}`, e)
      setError(getFineractErrorMessage(e, t(`manageGroups.errors.${command}`)))
      return false
    } finally {
      setBusy(false)
    }
  }

  const addGroup = async () => {
    if (!selected) return
    if (await changeMembership('associateGroups', selected.id)) {
      setSelected(undefined)
      setSearch('')
      setResults([])
    }
  }

  const removeGroup = async (group: GroupSummary) => {
    if (!confirm(t('manageGroups.confirmRemove', { name: group.name }))) return
    await changeMembership('disassociateGroups', group.id)
  }

  if (loadFailed)
    return (
      <div className="p-6 text-red-500" role="alert">
        {t('assignStaff.errors.failedFetchCenter')}
      </div>
    )
  if (!center) return <div className="p-6">{tc('actions.loading')}</div>

  const members = center.groupMembers ?? []
  const canRemove = can('DISASSOCIATEGROUPS_CENTER')
  const details = [
    [t('manageGroups.name'), selected?.name],
    [t('manageGroups.id'), selected?.id],
    [t('manageGroups.office'), selected?.officeName],
  ]

  return (
    <div className="min-h-screen px-6 py-8">
      <AppBreadCrumbs
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/centers' },
          {
            label: String(center.name),
            href: `/centers/${id}/general`,
            literal: true,
          },
          { label: t('manageGroups.title'), current: true },
        ]}
      />

      <h1 className="text-2xl font-semibold mt-2 mb-6">
        {t('manageGroups.title')}
      </h1>

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white dark:bg-zinc-800 rounded-lg shadow border border-zinc-200 dark:border-zinc-700">
          <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-700">
            <h2 className="text-lg font-medium">
              {t('manageGroups.addHeading')}
            </h2>
          </div>

          <div className="p-5 space-y-4">
            <div className="relative">
              <Label htmlFor={searchId} className="mb-1 block">
                {t('manageGroups.labelSearch')}
              </Label>
              <Input
                id={searchId}
                autoComplete="off"
                placeholder={t('manageGroups.placeholderSearch')}
                value={selected ? selected.name : search}
                // A reply clears the choice, so none may be made meanwhile.
                disabled={busy}
                onChange={e => {
                  setSelected(undefined)
                  setSearch(e.target.value)
                }}
              />
              {!selected &&
                search.trim().length >= SEARCH_MIN_LENGTH &&
                results.length > 0 && (
                  <div className="absolute z-10 mt-1 max-h-60 w-full overflow-y-auto rounded-md border bg-white dark:bg-zinc-800 shadow">
                    {results.map(group => (
                      <button
                        key={group.id}
                        type="button"
                        className="w-full text-left px-3 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer"
                        onClick={() => setSelected(group)}
                      >
                        {group.name}
                        {group.officeName ? (
                          <span className="text-zinc-500">
                            {' '}
                            • {group.officeName}
                          </span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                )}
            </div>

            <div className="border rounded">
              <div className="flex items-center justify-between px-4 py-3 border-b">
                <div className="font-medium">{t('manageGroups.details')}</div>
                <Button
                  size="icon"
                  className="bg-[#1074b9] hover:bg-[#0662a3] cursor-pointer"
                  onClick={addGroup}
                  disabled={!selected || busy}
                  title={t('manageGroups.titleAdd')}
                  aria-label={t('manageGroups.titleAdd')}
                >
                  <Plus className="w-4 h-4 text-white" />
                </Button>
              </div>

              <div className="divide-y">
                {details.map(([label, value]) => (
                  <div key={label} className="flex px-4 py-3">
                    <div className="w-40 text-zinc-600 dark:text-zinc-400">
                      {label}
                    </div>
                    <div className="flex-1">{value ?? '—'}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-800 rounded-lg shadow border border-zinc-200 dark:border-zinc-700">
          <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-700">
            <h2 className="text-lg font-medium">{t('manageGroups.members')}</h2>
          </div>

          <div className="p-2">
            {members.length === 0 ? (
              <div className="p-6 text-zinc-500">
                {t('manageGroups.noMembers')}
              </div>
            ) : (
              <ul className="divide-y">
                {members.map(group => (
                  <li key={group.id} className="flex items-center px-4 py-3">
                    <span className="py-1">{group.name}</span>
                    <div className="ml-auto" />
                    {canRemove && (
                      <Button
                        size="icon"
                        variant="destructive"
                        className="cursor-pointer"
                        onClick={() => removeGroup(group)}
                        disabled={busy}
                        title={t('manageGroups.titleRemove', {
                          name: group.name,
                        })}
                        aria-label={t('manageGroups.titleRemove', {
                          name: group.name,
                        })}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <div className="mt-8">
        <Button
          variant="outline"
          className="cursor-pointer"
          onClick={() => navigate(`/centers/${id}/general`)}
        >
          {t('manageGroups.backToCenter')}
        </Button>
      </div>
    </div>
  )
}

/** Adds existing groups to a center and takes them out again. */
const ManageCenterGroups = () => {
  const { id = '' } = useParams()
  // Keyed, so nothing chosen for one center is carried over to another.
  return <CenterGroups key={id} id={id} />
}

export default ManageCenterGroups
