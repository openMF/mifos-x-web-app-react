/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faUser, faCircle } from '@fortawesome/free-solid-svg-icons'
import { ClientApi, type GetClientsClientIdResponse } from '@/fineract-api'
import { formatDate } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import { useTranslation } from 'react-i18next'

interface ClientNavigationProps {
  clientId: number
}

/** Fields Fineract sends for a client that the generated type leaves out. */
type ClientDetails = Omit<
  GetClientsClientIdResponse,
  'activationDate' | 'externalId'
> & {
  status?: { value?: string }
  externalId?: string | { value?: string }
  middlename?: string
  mobileNo?: string
  staffName?: string
  activationDate?: number[]
  dateOfBirth?: number[]
}

const STATUS_COLORS: Record<string, string> = {
  'clientStatusType.active': 'text-green-500',
  'clientStatusType.pending': 'text-yellow-500',
}

const clientApi = new ClientApi(getConfiguration())

const ClientNavigation = ({ clientId }: ClientNavigationProps) => {
  const [client, setClient] = useState<ClientDetails | undefined>()
  const { t, i18n } = useTranslation('common')

  useEffect(() => {
    const fetchClient = async () => {
      try {
        const res = await clientApi.retrieveOne11(clientId)
        setClient(res.data as ClientDetails)
      } catch (err) {
        console.error('Failed to fetch client details', err)
      }
    }
    fetchClient()
  }, [clientId])

  if (!client)
    return <p className="text-gray-500">{t('navigation.loadingClientInfo')}</p>

  return (
    <div className="space-y-6 text-sm text-gray-700 dark:text-gray-300">
      {/* Header */}
      <div className="flex items-center gap-4">
        <FontAwesomeIcon
          icon={faUser}
          size="2x"
          className="text-gray-700 dark:text-gray-200"
        />
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            {client.displayName}
            <FontAwesomeIcon
              icon={faCircle}
              className={
                STATUS_COLORS[client.status?.code ?? ''] ?? 'text-gray-400'
              }
              title={client.status?.value}
            />
          </h2>
          <p className="text-gray-500">
            {t('fields.accountNo')}:{' '}
            <span className="font-medium">{client.accountNo}</span> |{' '}
            {t('fields.externalId')}:{' '}
            <span className="font-medium">
              {(typeof client.externalId === 'string'
                ? client.externalId
                : client.externalId?.value) || t('actions.na')}
            </span>
          </p>
        </div>
      </div>

      {/* Tabbed Content */}
      <div className="border-t pt-6">
        <div className="grid grid-cols-2 gap-y-3">
          <div className="font-medium">{t('fields.firstName')}:</div>
          <div>{client.firstname || '-'}</div>

          <div className="font-medium">{t('navigation.middleName')}:</div>
          <div>{client.middlename || '-'}</div>

          <div className="font-medium">{t('fields.lastName')}:</div>
          <div>{client.lastname || '-'}</div>

          <div className="font-medium">{t('navigation.dateOfBirth')}:</div>
          <div>{formatDate(client.dateOfBirth, i18n.language, '-')}</div>

          <div className="font-medium">{t('navigation.mobileNumber')}:</div>
          <div>{client.mobileNo || '-'}</div>

          <div className="font-medium">{t('navigation.activationDate')}:</div>
          <div>{formatDate(client.activationDate, i18n.language, '-')}</div>

          <div className="font-medium">{t('navigation.associatedOffice')}:</div>
          <div>{client.officeName || '-'}</div>

          <div className="font-medium">{t('navigation.associatedStaff')}:</div>
          <div>{client.staffName || '-'}</div>
        </div>

        {/* Tabs for Accounts & Groups */}
        <div className="pt-8">
          <h3 className="text-lg font-semibold mb-3">
            {t('navigation.loanAccounts')}
          </h3>
          <p className="text-gray-500">[Loan account table goes here]</p>

          <h3 className="text-lg font-semibold mt-6 mb-3">
            {t('navigation.savingsAccounts')}
          </h3>
          <p className="text-gray-500">[Savings account table goes here]</p>

          <h3 className="text-lg font-semibold mt-6 mb-3">
            {t('navigation.shareAccounts')}
          </h3>
          <p className="text-gray-500">[Share account table goes here]</p>

          <h3 className="text-lg font-semibold mt-6 mb-3">
            {t('navigation.groupMemberships')}
          </h3>
          <p className="text-gray-500">[Group membership info goes here]</p>
        </div>
      </div>
    </div>
  )
}

export default ClientNavigation
