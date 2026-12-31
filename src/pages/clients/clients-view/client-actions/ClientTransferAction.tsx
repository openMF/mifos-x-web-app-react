/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { GroupsApi } from '@/fineract-api'
import { dateArrayToInputValue } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import ClientActionFrame from './ClientActionFrame'
import { clientApi, useClientAction } from './use-client-action'

const groupsApi = new GroupsApi(getConfiguration())

/** Fineract's client status "Transfer in progress" */
const TRANSFER_IN_PROGRESS = 303

type Group = { id?: number; name?: string; active?: boolean }

interface ClientTransferActionProps {
  command: 'withdrawTransfer' | 'acceptTransfer' | 'rejectTransfer'
  title: string
  successMessage: string
  failedSubmitError: string
}

/**
 * Ends a proposed client transfer. Fineract takes only a note with these
 * commands, so the proposed date is shown and not sent. A client that is in one
 * group also gets a group of the new office when the transfer is accepted.
 */
const ClientTransferActionForm = ({
  command,
  title,
  successMessage,
  failedSubmitError,
}: ClientTransferActionProps) => {
  const { t } = useTranslation('clients')
  const { id, client, error, setError, submitting, submit, backToClient } =
    useClientAction(TRANSFER_IN_PROGRESS)

  const [transferDate, setTransferDate] = useState('')
  const [note, setNote] = useState('')
  const [groups, setGroups] = useState<Group[]>()
  const [groupId, setGroupId] = useState('')

  const needsGroup =
    command === 'acceptTransfer' && client?.groups?.length === 1
  const officeId = client?.transferToOfficeId

  useEffect(() => {
    let stale = false
    const fetchDate = async () => {
      try {
        const res = await clientApi.retrieveTransferTemplate(Number(id))
        if (!stale) {
          setTransferDate(
            dateArrayToInputValue(res.data as unknown as number[])
          )
        }
      } catch (err) {
        if (!stale) {
          console.error('Failed to fetch the proposed transfer date', err)
          setError(t('clientTransfer.failedFetchDate'))
        }
      }
    }
    fetchDate()
    return () => {
      stale = true
    }
  }, [id, setError, t])

  useEffect(() => {
    if (!needsGroup) return
    let stale = false
    const fetchGroups = async () => {
      try {
        const res = await groupsApi.retrieveAll24(officeId)
        const all = res.data as unknown as Group[]
        if (!stale) setGroups(all.filter(group => group.active))
      } catch (err) {
        if (!stale) {
          console.error('Failed to fetch groups', err)
          setError(t('acceptTransfer.failedFetchGroups'))
        }
      }
    }
    fetchGroups()
    return () => {
      stale = true
    }
  }, [needsGroup, officeId, setError, t])

  const onSubmit = () => {
    submit(
      command,
      {
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(needsGroup ? { destinationGroupId: Number(groupId) } : {}),
      },
      successMessage,
      failedSubmitError
    )
  }

  return (
    <ClientActionFrame
      clientId={id}
      clientName={client?.displayName}
      title={title}
      error={error}
      confirmDisabled={!client || (needsGroup && !groupId)}
      submitting={submitting}
      onSubmit={onSubmit}
      onCancel={backToClient}
    >
      <div className="space-y-2">
        <Label htmlFor="transferDate" className="text-sm font-medium">
          {t('clientTransfer.labelDate')}
        </Label>
        <Input id="transferDate" type="date" readOnly value={transferDate} />
      </div>

      {needsGroup && (
        <div className="space-y-2">
          <Label htmlFor="destinationGroupId" className="text-sm font-medium">
            {t('acceptTransfer.labelGroup')}
          </Label>
          <Select value={groupId} onValueChange={setGroupId}>
            <SelectTrigger id="destinationGroupId" className="w-full">
              <SelectValue placeholder={t('acceptTransfer.selectGroup')} />
            </SelectTrigger>
            <SelectContent>
              {(groups ?? []).map(group => (
                <SelectItem key={group.id} value={String(group.id)}>
                  {group.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {groups?.length === 0 && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              {t('acceptTransfer.noActiveGroup')}
            </p>
          )}
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="note" className="text-sm font-medium">
          {t('clientTransfer.labelNote')}
        </Label>
        <Textarea
          id="note"
          value={note}
          maxLength={1000}
          onChange={e => setNote(e.target.value)}
        />
      </div>
    </ClientActionFrame>
  )
}

/** A form per client: what was typed for one is never sent for another */
const ClientTransferAction = (props: ClientTransferActionProps) => {
  const { id } = useParams()
  return <ClientTransferActionForm key={id} {...props} />
}

export default ClientTransferAction
