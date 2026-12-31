/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'

import {
  ClientApi,
  GroupsApi,
  type ClientSearchData,
  type GetGroupsGroupIdResponse,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { isPendingApproval } from '@/pages/loans/create-loan-account/loan-account-form'
import {
  fineractErrorMessage,
  memberCommandBody,
  type MemberCommand,
} from './group-members'

import { Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

const groupsApi = new GroupsApi(getConfiguration())
const clientApi = new ClientApi(getConfiguration())

const MAX_SUGGESTIONS = 8

const ManageGroupMembers = () => {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const { t } = useTranslation('groups')
  const { t: tc } = useTranslation('common')

  const [group, setGroup] = useState<GetGroupsGroupIdResponse>()
  const [clientMembers, setClientMembers] = useState<ClientSearchData[]>([])

  // left card – autocomplete + selected client details
  const [search, setSearch] = useState('')
  const [clientsData, setClientsData] = useState<ClientSearchData[]>([])
  const [selectedClient, setSelectedClient] = useState<ClientSearchData | null>(
    null
  )
  const [busy, setBusy] = useState(false)

  // load group + existing members
  useEffect(() => {
    ;(async () => {
      try {
        const res = await groupsApi.retrieveOne15(
          Number(id),
          undefined,
          undefined,
          {
            params: { associations: 'clientMembers' },
          }
        )
        setGroup(res.data)
        const dataRecord = res.data as unknown as Record<string, unknown>
        const members = Array.from(
          (Array.isArray(dataRecord?.clientMembers)
            ? dataRecord.clientMembers
            : []) as ClientSearchData[]
        )
        setClientMembers(members)
      } catch (e) {
        console.error('Failed to load group/members', e)
      }
    })()
  }, [id])

  const officeId = group?.officeId
  const memberCount = clientMembers.length

  // Fineract only takes clients of the group's office
  useEffect(() => {
    let cancel = false
    ;(async () => {
      const name = search.trim()
      if (!name || officeId === undefined) {
        setClientsData([])
        return
      }
      try {
        const res = await clientApi.retrieveAll21(
          officeId,
          undefined, // externalId
          name,
          undefined, // firstName
          undefined, // lastName
          undefined, // status
          undefined, // underHierarchy
          0,
          MAX_SUGGESTIONS + memberCount, // members are left out of the suggestions
          'displayName',
          'ASC'
        )
        if (!cancel) {
          setClientsData((res.data.pageItems ?? []) as ClientSearchData[])
        }
      } catch (e) {
        console.error('Client search failed', e)
      }
    })()
    return () => {
      cancel = true
    }
  }, [search, officeId, memberCount])

  // compute what to show in the dropdown (client list)
  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase()
    const memberIds = new Set(clientMembers.map(c => c.id))
    return clientsData
      .filter(
        c => c.displayName?.toLowerCase().includes(q) && !memberIds.has(c.id)
      )
      .slice(0, MAX_SUGGESTIONS)
  }, [clientsData, clientMembers, search])

  /** Sends the command; returns true when it waits for a checker, so the list is left as it is */
  const runMemberCommand = async (
    clientId: number | undefined,
    command: MemberCommand
  ) => {
    const res = await groupsApi.activateOrGenerateCollectionSheet(
      Number(id),
      memberCommandBody(clientId),
      command
    )
    const pending = isPendingApproval(res.data)
    if (pending) toast.info(t('manageMembers.sentForApproval'))
    return pending
  }

  const addClient = async () => {
    if (!selectedClient || !id) return
    setBusy(true)
    try {
      const pending = await runMemberCommand(
        selectedClient.id,
        'associateClients'
      )
      if (!pending) {
        setClientMembers(prev => {
          if (prev.find(c => c.id === selectedClient.id)) return prev // no dupes
          return [...prev, selectedClient]
        })
      }
      setSelectedClient(null)
      setSearch('')
    } catch (e) {
      toast.error(fineractErrorMessage(e) ?? t('manageMembers.addFailed'))
    } finally {
      setBusy(false)
    }
  }

  const removeClient = async (client: ClientSearchData) => {
    if (!id) return
    if (
      !confirm(t('manageMembers.confirmRemove', { name: client.displayName }))
    )
      return
    setBusy(true)
    try {
      const pending = await runMemberCommand(client.id, 'disassociateClients')
      if (!pending) {
        setClientMembers(prev => prev.filter(c => c.id !== client.id))
      }
    } catch (e) {
      toast.error(fineractErrorMessage(e) ?? t('manageMembers.removeFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen px-6 py-8">
      <AppBreadCrumbs
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/groups' },
          {
            label: group?.name ?? t('view.groupName'),
            href: `/groups/${id}/general`,
          },
          { label: t('manageMembers.breadcrumb'), current: true },
        ]}
      />

      <h1 className="text-2xl font-semibold mt-2 mb-6">
        {t('manageMembers.heading')}
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* LEFT: Add Clients card */}
        <div className="bg-white dark:bg-zinc-800 rounded-lg shadow border border-zinc-200 dark:border-zinc-700">
          <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-700">
            <h3 className="text-lg font-medium">
              {t('manageMembers.addClients')}
            </h3>
          </div>

          <div className="p-5 space-y-4">
            {/* Autocomplete input */}
            <div className="relative">
              <Label className="mb-1 block">
                {t('manageMembers.labelClient')}
              </Label>
              <Input
                placeholder={t('manageMembers.placeholderSearch')}
                value={selectedClient ? selectedClient.displayName : search}
                onChange={e => {
                  setSelectedClient(null)
                  setSearch(e.target.value)
                }}
              />
              {/* lightweight dropdown – replace with your Autocomplete component if you prefer */}
              {!selectedClient && search && filteredClients.length > 0 && (
                <div className="absolute z-10 mt-1 w-full rounded-md border bg-white dark:bg-zinc-800 shadow">
                  {filteredClients.map(c => (
                    <button
                      key={c.id}
                      type="button"
                      className="w-full text-left px-3 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-700"
                      onClick={() => {
                        setSelectedClient(c)
                      }}
                    >
                      {c.displayName}
                      {c.officeName ? (
                        <span className="text-zinc-500"> • {c.officeName}</span>
                      ) : null}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Selected client details table */}
            <div className="border rounded">
              <div className="flex items-center justify-between px-4 py-3 border-b">
                <div className="font-medium">
                  {t('manageMembers.clientDetails')}
                </div>
                <Button
                  size="icon"
                  className="bg-[#1074b9] hover:bg-[#0662a3]"
                  onClick={addClient}
                  disabled={!selectedClient || busy}
                  title={t('manageMembers.titleAdd')}
                >
                  <Plus className="w-4 h-4 text-white" />
                </Button>
              </div>

              <div className="divide-y">
                <div className="flex px-4 py-3">
                  <div className="w-40 text-zinc-600">
                    {t('manageMembers.tableName')}
                  </div>
                  <div className="flex-1">
                    {selectedClient?.displayName ?? '—'}
                  </div>
                </div>
                <div className="flex px-4 py-3">
                  <div className="w-40 text-zinc-600">
                    {t('manageMembers.tableId')}
                  </div>
                  <div className="flex-1">{selectedClient?.id ?? '—'}</div>
                </div>
                <div className="flex px-4 py-3">
                  <div className="w-40 text-zinc-600">
                    {t('manageMembers.tableOffice')}
                  </div>
                  <div className="flex-1">
                    {selectedClient?.officeName ?? '—'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: Client Members list */}
        <div className="bg-white dark:bg-zinc-800 rounded-lg shadow border border-zinc-200 dark:border-zinc-700">
          <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-700">
            <h3 className="text-lg font-medium">
              {t('manageMembers.clientMembers')}
            </h3>
          </div>

          <div className="p-2">
            {clientMembers.length === 0 ? (
              <div className="p-6 text-zinc-500">
                {t('manageMembers.noMembers')}
              </div>
            ) : (
              <ul className="divide-y">
                {clientMembers.map(c => (
                  <li key={c.id} className="flex items-center px-4 py-3">
                    <span className="py-1">{c.displayName}</span>
                    <div className="ml-auto" />
                    <Button
                      size="icon"
                      variant="destructive"
                      onClick={() => removeClient(c)}
                      disabled={busy}
                      title={t('manageMembers.titleRemove')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Footer actions */}
      <div className="mt-8">
        <Button variant="outline" onClick={() => navigate(-1)}>
          {t('manageMembers.backToGroup')}
        </Button>
      </div>
    </div>
  )
}

export default ManageGroupMembers
