/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import fineract from '@/lib/axios'
import { faBuilding, faCircle } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { formatDate } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import { useTranslation } from 'react-i18next'
import { CentersApi, type GetCentersCenterIdResponse } from '@/fineract-api'
import type { MeetingCalendar } from '../types'

/** Fields Fineract sends for a center that the generated type leaves out. */
interface CenterDetails extends GetCentersCenterIdResponse {
  accountNo?: string
  externalId?: string
  staffName?: string
  activationDate?: number[]
  groupMembers?: unknown[]
  collectionMeetingCalendar?: MeetingCalendar
}

/** Counts of the GroupSummaryCounts report, by lower case column name. */
type CenterSummary = Record<string, number>

interface CenterProps {
  centerId: number
}

// PostgreSQL sends the column names of the report in lower case (activeclients)
// and other servers send activeClients, so they are read in lower case.
const readSummary = (row: Record<string, number>): CenterSummary =>
  Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key.toLowerCase(), value])
  )

const centerApi = new CentersApi(getConfiguration())

const CenterNavigation = ({ centerId }: CenterProps) => {
  //states to keep a record of the previous selections
  const [centerDetails, setCenterDetails] = useState<CenterDetails | null>(null)
  const [centerSummary, setCenterSummary] = useState<CenterSummary | null>(null)
  const { t, i18n } = useTranslation('common')

  useEffect(() => {
    const fetchCenterData = async () => {
      try {
        const [detailRes, summaryRes] = await Promise.all([
          // For a center, "all" returns neither of these
          centerApi.retrieveOne14(centerId, undefined, {
            params: { associations: 'groupMembers,collectionMeetingCalendar' },
          }),
          fineract.get('/v1/runreports/GroupSummaryCounts', {
            params: { R_groupId: centerId, genericResultSet: false },
          }),
        ])

        setCenterDetails(detailRes.data as CenterDetails)
        if (Array.isArray(summaryRes.data) && summaryRes.data.length > 0) {
          setCenterSummary(readSummary(summaryRes.data[0]))
        } else {
          setCenterSummary(null)
        }
      } catch (err) {
        console.error('Error fetching center data:', err)
      }
    }

    fetchCenterData()
  }, [centerId])

  if (!centerDetails) {
    return <p className="text-gray-500">{t('navigation.loadingCenterInfo')}</p>
  }

  const meeting = centerDetails.collectionMeetingCalendar
  const nextMeetingDate = meeting?.nextTenRecurringDates?.[0]

  return (
    <div className="space-y-6 text-sm text-gray-700 dark:text-gray-300">
      {/* Header */}
      <div className="flex items-center gap-4">
        <FontAwesomeIcon
          icon={faBuilding}
          size="2x"
          className="text-gray-700 dark:text-gray-200"
        />
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            {centerDetails.name}
            <FontAwesomeIcon
              icon={faCircle}
              className={
                centerDetails.status?.code === 'groupingStatusType.active'
                  ? 'text-green-500'
                  : 'text-gray-400'
              }
              title={centerDetails.status?.description}
            />
          </h2>
          <p className="text-gray-500">
            {t('fields.accountNo')}:{' '}
            <span className="font-medium">{centerDetails.accountNo}</span>
          </p>
          {centerDetails.externalId && (
            <p className="text-gray-500">
              {t('fields.externalId')}:{' '}
              <span className="font-medium">{centerDetails.externalId}</span>
            </p>
          )}
        </div>
      </div>

      {/* Details */}
      <div className="grid grid-cols-2 gap-y-3">
        <div className="font-medium">{t('navigation.activationDate')}:</div>
        <div>
          {formatDate(
            centerDetails.activationDate,
            i18n.language,
            t('actions.na')
          )}
        </div>

        <div className="font-medium">{t('navigation.associatedOfficer')}:</div>
        <div>{centerDetails.staffName || t('actions.na')}</div>

        {centerSummary && (
          <>
            <div className="font-medium">
              {t('navigation.numberOfActiveClients')}:
            </div>
            <div>{centerSummary.activeclients}</div>

            <div className="font-medium">
              {t('navigation.numberOfActiveClientLoans')}:
            </div>
            <div>{centerSummary.activeclientloans}</div>

            <div className="font-medium">
              {t('navigation.numberOfActiveClientBorrowers')}:
            </div>
            <div>{centerSummary.activeclientborrowers}</div>

            <div className="font-medium">
              {t('navigation.numberOfOverdueGroupLoans')}:
            </div>
            <div>{centerSummary.overduegrouploans}</div>

            <div className="font-medium">
              {t('navigation.numberOfOverdueClientLoans')}:
            </div>
            <div>{centerSummary.overdueclientloans}</div>
          </>
        )}

        {nextMeetingDate && (
          <>
            <div className="font-medium">
              {t('navigation.nextMeetingDate')}:
            </div>
            <div>{formatDate(nextMeetingDate, i18n.language)}</div>
          </>
        )}

        {meeting?.humanReadable && (
          <>
            <div className="font-medium">
              {t('navigation.meetingFrequency')}:
            </div>
            <div>{meeting.humanReadable}</div>
          </>
        )}

        <div className="font-medium">{t('navigation.numberOfGroups')}:</div>
        <div>{centerDetails.groupMembers?.length ?? 0}</div>
      </div>
    </div>
  )
}

export default CenterNavigation
