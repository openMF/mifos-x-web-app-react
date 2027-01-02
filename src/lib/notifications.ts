/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  FixedDepositAccountApi,
  LoansApi,
  RecurringDepositAccountApi,
  SavingsAccountApi,
  ShareAccountApi,
  type GetNotification,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'

/** Sent on window once the notifications are marked as read, so an open list can follow */
export const NOTIFICATIONS_READ_EVENT = 'mifos:notifications-read'

// Loans name their group as group.id, the other accounts as groupId
type AccountOwner = {
  clientId?: number
  groupId?: number
  group?: { id?: number }
}

/** A notification only has the account's id, so its client or group is read first */
const fetchAccountOwner = async (
  objectType: string,
  id: number
): Promise<AccountOwner> => {
  const config = getConfiguration()
  switch (objectType) {
    case 'loan':
      return (await new LoansApi(config).retrieveLoan(id)).data as AccountOwner
    case 'savingsAccount':
      return (await new SavingsAccountApi(config).retrieveOne25(id))
        .data as AccountOwner
    case 'fixedDeposit':
      return (await new FixedDepositAccountApi(config).retrieveOne19(id))
        .data as AccountOwner
    case 'recurringDepositAccount':
      return (await new RecurringDepositAccountApi(config).retrieveOne22(id))
        .data as AccountOwner
    case 'shareAccount':
      return (await new ShareAccountApi(config).retrieveAccount(id, 'share'))
        .data as AccountOwner
    default:
      return {}
  }
}

/** The page of the client, group, center, product or account a notification is about */
export const getNotificationPath = async ({
  objectType,
  objectId,
}: GetNotification): Promise<string> => {
  if (!objectType || !objectId) throw new Error('Notification has no target')

  switch (objectType) {
    case 'client':
      return `/clients/${objectId}/general`
    case 'group':
      return `/groups/${objectId}/general`
    case 'center':
      return `/centers/${objectId}/general`
    case 'loanProduct':
      return `/products/loan-products/${objectId}/general`
    case 'shareProduct':
      return `/products/share-products/${objectId}`
  }

  const account = await fetchAccountOwner(objectType, objectId)
  const { clientId } = account
  const groupId = account.groupId ?? account.group?.id
  if (!clientId && !groupId) {
    throw new Error(`No page for notification type ${objectType}`)
  }
  const owner = clientId ? `/clients/${clientId}` : `/groups/${groupId}`

  // The loan account view is only routed under /groups
  if (groupId && objectType === 'loan') {
    return `/groups/${groupId}/loans-accounts/${objectId}/general`
  }
  if (objectType === 'savingsAccount') {
    return `${owner}/savings-accounts/${objectId}/general`
  }
  if (clientId && objectType === 'shareAccount') {
    return `${owner}/shares-accounts/${objectId}/general`
  }
  if (clientId && objectType === 'recurringDepositAccount') {
    return `${owner}/recurring-deposits-accounts/${objectId}/general`
  }
  // The other accounts have no page yet, so the page that lists them opens
  return `${owner}/general`
}

export const formatNotificationTime = (createdAt: string, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(createdAt))
