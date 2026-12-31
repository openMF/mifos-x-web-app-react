/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useState } from 'react'
import { useParams } from 'react-router-dom'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { dateArrayToInputValue, todayInputValue } from '@/lib/date-utils'
import ClientActionFrame from './ClientActionFrame'
import { useClientAction, type ActionClient } from './use-client-action'

interface ClientStatusDateActionProps {
  command: 'reactivate' | 'undoRejection'
  dateField: 'reactivationDate' | 'reopenedDate'
  requiredStatus: number
  /**
   * The date the client got its status, where Fineract sends it; an earlier
   * date is refused
   */
  earliestDate?: (client: ActionClient) => number[] | undefined
  title: string
  dateLabel: string
  dateRequiredError: string
  dateInFutureError: string
  dateTooEarlyError?: string
  successMessage: string
  failedSubmitError: string
}

/** A client action that only asks for its date (reactivate, undo rejection) */
const ClientStatusDateActionForm = ({
  command,
  dateField,
  requiredStatus,
  earliestDate,
  title,
  dateLabel,
  dateRequiredError,
  dateInFutureError,
  dateTooEarlyError,
  successMessage,
  failedSubmitError,
}: ClientStatusDateActionProps) => {
  const { id, client, error, setError, submitting, submit, backToClient } =
    useClientAction(requiredStatus)
  const [actionDate, setActionDate] = useState(todayInputValue())

  const today = todayInputValue()
  const minDate = client ? dateArrayToInputValue(earliestDate?.(client)) : ''

  const validate = (): string | null => {
    if (!actionDate) return dateRequiredError
    if (actionDate > today) return dateInFutureError
    if (minDate && actionDate < minDate) return dateTooEarlyError ?? null
    return null
  }

  const onSubmit = () => {
    const message = validate()
    if (message) {
      setError(message)
      return
    }
    submit(
      command,
      { [dateField]: actionDate, dateFormat: 'yyyy-MM-dd', locale: 'en' },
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
      confirmDisabled={!client || !actionDate}
      submitting={submitting}
      onSubmit={onSubmit}
      onCancel={backToClient}
    >
      <div className="space-y-2">
        <Label htmlFor={dateField} className="text-sm font-medium">
          {dateLabel}
        </Label>
        <Input
          id={dateField}
          type="date"
          required
          min={minDate || undefined}
          max={today}
          value={actionDate}
          onChange={e => {
            setActionDate(e.target.value)
            setError(null)
          }}
        />
      </div>
    </ClientActionFrame>
  )
}

/** A form per client: what was typed for one is never sent for another */
const ClientStatusDateAction = (props: ClientStatusDateActionProps) => {
  const { id } = useParams()
  return <ClientStatusDateActionForm key={id} {...props} />
}

export default ClientStatusDateAction
