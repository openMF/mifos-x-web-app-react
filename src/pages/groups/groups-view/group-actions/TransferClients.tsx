/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { AxiosError } from 'axios'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import type { RouteSuccessState } from '@/components/custom/route-success-message/RouteSuccessMessage'
import AppMultiSelect from '@/components/custom/select/AppMultiSelect'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

import {
  GroupsApi,
  type GetGroupsPageItems,
  type PostGroupsGroupIdRequest,
} from '@/fineract-api'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { formatDate } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import type { ExtendedGroupResponse } from '@/pages/groups/types'
import { isPendingApproval } from '@/pages/loans/create-loan-account/loan-account-form'

const groupsApi = new GroupsApi(getConfiguration())

const SEARCH_DEBOUNCE_MS = 300
const SEARCH_LIMIT = 10

// Fields that Fineract returns but the generated type does not have
interface DestinationGroup extends GetGroupsPageItems {
  activationDate?: string | number[]
  staffName?: string
  externalId?: string
}

// The search text is kept to not show old results for a new search
interface SearchResult {
  term: string
  groups: DestinationGroup[]
}

// The generated type has clients as a Set, which becomes {} in JSON
interface TransferClientsRequest {
  clients: { id: number }[]
  destinationGroupId: number
  inheritDestinationGroupLoanOfficer: boolean
  locale: string
}

type GroupApiErrorResponse = {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

const TransferClients = () => {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const { t } = useTranslation('groups')
  const { t: tc } = useTranslation('common')

  const [group, setGroup] = useState<ExtendedGroupResponse | null>(null)
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([])
  const [inheritLoanOfficer, setInheritLoanOfficer] = useState(false)

  const [search, setSearch] = useState('')
  const [result, setResult] = useState<SearchResult | null>(null)
  const [destination, setDestination] = useState<DestinationGroup | null>(null)

  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const mountedRef = useRef(true)

  const searchTerm = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS)
  const officeId = group?.officeId
  const members = group?.clientMembers ?? []
  const groups = result?.term === search.trim() ? result.groups : null

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await groupsApi.retrieveOne15(
          Number(id),
          undefined,
          undefined,
          { params: { associations: 'clientMembers' } }
        )
        if (!cancelled) setGroup(res.data as ExtendedGroupResponse)
      } catch (e) {
        console.error('Failed to fetch group', e)
        if (!cancelled) setError(t('transferClients.errors.failedLoad'))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [id, t])

  useEffect(() => {
    if (searchTerm.length < 2 || !officeId) return
    let cancelled = false
    ;(async () => {
      try {
        // Fineract allows a transfer only between groups of the same office
        const res = await groupsApi.retrieveAll24(
          officeId,
          undefined,
          undefined,
          searchTerm,
          undefined,
          true,
          0,
          SEARCH_LIMIT + 1, // one more, as the current group is left out
          'name',
          'ASC'
        )
        if (cancelled) return
        const found = Array.from(res.data.pageItems ?? [])
        setResult({
          term: searchTerm,
          groups: found.filter(g => String(g.id) !== id).slice(0, SEARCH_LIMIT),
        })
      } catch (e) {
        console.error('Failed to search groups', e)
        if (cancelled) return
        setResult(null)
        setError(t('transferClients.errors.failedSearch'))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [searchTerm, officeId, id, t])

  const submitDisabled =
    selectedMemberIds.length === 0 || !destination?.id || saving

  const onSubmit = async () => {
    if (!destination?.id) return
    setSaving(true)
    setError(null)
    try {
      const payload: TransferClientsRequest = {
        clients: selectedMemberIds.map(memberId => ({ id: Number(memberId) })),
        destinationGroupId: destination.id,
        inheritDestinationGroupLoanOfficer: inheritLoanOfficer,
        locale: 'en',
      }
      const res = await groupsApi.activateOrGenerateCollectionSheet(
        Number(id),
        payload as unknown as PostGroupsGroupIdRequest,
        'transferClients'
      )
      if (!mountedRef.current) return
      const state: RouteSuccessState = {
        successMessage: isPendingApproval(res.data)
          ? t('transferClients.sentForApproval')
          : t('transferClients.success'),
      }
      navigate(`/groups/${id}/general`, { state })
    } catch (e) {
      console.error('Failed to transfer clients', e)
      if (!mountedRef.current) return
      const data = (e as AxiosError<GroupApiErrorResponse>).response?.data
      setError(
        data?.errors?.[0]?.defaultUserMessage ||
          data?.defaultUserMessage ||
          t('transferClients.errors.notConfirmed')
      )
    } finally {
      if (mountedRef.current) setSaving(false)
    }
  }

  const notSet = t('transferClients.details.unassigned')
  const destinationDetails = destination && [
    [t('transferClients.details.name'), destination.name],
    [t('transferClients.details.id'), destination.id],
    [
      t('transferClients.details.activationDate'),
      destination.activationDate
        ? formatDate(destination.activationDate)
        : t('transferClients.details.notActivated'),
    ],
    [t('transferClients.details.staff'), destination.staffName ?? notSet],
    [t('transferClients.details.externalId'), destination.externalId || notSet],
  ]

  return (
    <div className="min-h-screen px-6 py-10 bg-gray-50 dark:bg-zinc-900">
      <AppBreadCrumbs
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/groups' },
          {
            label: group?.name ?? t('view.groupName'),
            href: `/groups/${id}/general`,
          },
          { label: t('transferClients.breadcrumb'), current: true },
        ]}
      />

      <div className="bg-white dark:bg-zinc-800 shadow-md rounded-lg p-8 max-w-3xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">
          {t('transferClients.heading')}
        </h2>

        <div className="space-y-8">
          {/* Members */}
          <div className="space-y-2">
            <AppMultiSelect
              selectLabel={t('transferClients.labelSelectMembers')}
              selectValues={selectedMemberIds}
              selectOnChange={values => {
                setError(null)
                setSelectedMemberIds(values)
              }}
              selectPlaceholder={t('transferClients.placeholderMembers')}
              selectOptions={members.map(member => ({
                id: member.id ?? '',
                name: member.displayName ?? '',
              }))}
              selectClassname="w-full space-y-2"
            />
            {group && members.length === 0 && (
              <p className="text-sm text-muted-foreground">
                {t('transferClients.noMembers')}
              </p>
            )}
          </div>

          {/* Inherit loan officer */}
          <div className="flex items-center gap-3">
            <Checkbox
              id="inherit-lo"
              checked={inheritLoanOfficer}
              disabled={!group}
              onCheckedChange={v => {
                setError(null)
                setInheritLoanOfficer(Boolean(v))
              }}
            />
            <Label htmlFor="inherit-lo" className="cursor-pointer">
              {t('transferClients.labelInheritLoanOfficer')}
            </Label>
          </div>

          {/* Destination group */}
          <div className="relative space-y-2">
            <Label htmlFor="destination-group">
              {t('transferClients.labelDestinationGroup')}
            </Label>
            <Input
              id="destination-group"
              autoComplete="off"
              disabled={!group}
              placeholder={t('transferClients.placeholderSearchGroup')}
              value={destination?.name ?? search}
              onChange={e => {
                setDestination(null)
                setError(null)
                setSearch(e.target.value)
              }}
            />
            {!destination && groups && (
              <div className="absolute z-10 w-full max-h-64 overflow-y-auto rounded-md border bg-white dark:bg-zinc-800 shadow">
                {groups.map(g => (
                  <button
                    key={g.id}
                    type="button"
                    className="block w-full px-3 py-2 text-left text-sm hover:bg-accent cursor-pointer"
                    onClick={() => setDestination(g)}
                  >
                    {g.name}
                  </button>
                ))}
                {groups.length === 0 && (
                  <p className="px-3 py-2 text-sm text-muted-foreground">
                    {t('transferClients.noGroups')}
                  </p>
                )}
              </div>
            )}
          </div>

          {destinationDetails && (
            <div className="rounded-md border p-4 text-sm">
              <h3 className="font-medium mb-2">
                {t('transferClients.details.heading')}
              </h3>
              <dl className="grid grid-cols-2 gap-2">
                {destinationDetails.map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-4 pt-2">
            <Button
              type="button"
              variant="outline"
              className="cursor-pointer"
              disabled={saving}
              onClick={() => navigate(`/groups/${id}/general`)}
            >
              {tc('actions.cancel')}
            </Button>
            <Button
              type="button"
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white cursor-pointer"
              disabled={submitDisabled}
              onClick={() => void onSubmit()}
            >
              {tc('actions.submit')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default TransferClients
