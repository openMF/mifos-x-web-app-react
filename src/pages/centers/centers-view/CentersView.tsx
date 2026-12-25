/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate, useParams } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCircle } from '@fortawesome/free-solid-svg-icons'

import { CentersApi } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  isCenterClosed,
  type ExtendedCenterResponse,
} from '@/pages/centers/center-types'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import RouteSuccessMessage from '@/components/custom/route-success-message/RouteSuccessMessage'
import { Menu } from 'lucide-react'
import AppTabs from '@/components/custom/tabs/AppTabs'
import Dropdown from '@/components/custom/navbar/Dropdown'
import type { DropdownOption } from '@/components/custom/navbar/dropdown-options'
import { CENTER_ACTION_PERMISSIONS } from '@/lib/route-permissions'
import { useTranslation } from 'react-i18next'
import { formatDate } from '@/lib/date-utils'
import centerPlaceholder from '@/assets/images/center_placeholder.png'

// API instance
const centersApi = new CentersApi(getConfiguration())

const CentersView = () => {
  const navigate = useNavigate()
  const { id } = useParams()
  const { t, i18n } = useTranslation('centers')
  const { t: tc } = useTranslation('common')
  const { pathname } = useLocation()

  // State to hold center details
  const [center, setCenter] = useState<ExtendedCenterResponse>()
  const [fetchError, setFetchError] = useState(false)

  // Fetch center details with group members and meeting calendar on mount
  useEffect(() => {
    let ignore = false
    setCenter(undefined)
    setFetchError(false)
    const fetchCenter = async () => {
      try {
        const res = await centersApi.retrieveOne14(Number(id), undefined, {
          params: { associations: 'groupMembers,collectionMeetingCalendar' },
        })
        if (ignore) return
        setCenter(res.data as ExtendedCenterResponse)
      } catch (err) {
        if (ignore) return
        console.error('Failed to fetch center', err)
        setFetchError(true)
      }
    }
    fetchCenter()
    return () => {
      ignore = true
    }
  }, [id])

  // Handle delete action
  const handleDelete = async () => {
    try {
      await centersApi.delete10(Number(id))
      navigate('/centers')
    } catch (err) {
      console.error('Failed to delete center', err)
    }
  }

  // Loading / error states
  if (fetchError)
    return <div className="p-6 text-red-500">{t('failedToLoad')}</div>
  if (!center) return <div className="p-6">{tc('actions.loading')}</div>

  // Map backend status codes to Tailwind dot and badge colors
  const statusVal = center.status?.code
  const statusColorMap: Record<string, string> = {
    'groupingStatusType.active': 'text-green-400',
    'groupingStatusType.pending': 'text-yellow-400',
    'groupingStatusType.inactive': 'text-orange-400',
    'groupingStatusType.closed': 'text-zinc-400',
  }
  const statusBadgeColorMap: Record<string, string> = {
    'groupingStatusType.active': 'bg-green-500 text-white',
    'groupingStatusType.pending': 'bg-yellow-500 text-black',
    'groupingStatusType.inactive': 'bg-orange-500 text-white',
    'groupingStatusType.closed': 'bg-zinc-500 text-white',
  }
  const statusClass = statusColorMap[statusVal ?? ''] ?? 'text-zinc-400'
  const statusBadgeClass =
    statusBadgeColorMap[statusVal ?? ''] ?? 'bg-zinc-500 text-white'
  const statusLabel =
    center.status?.description ||
    (center.status as { value?: string } | undefined)?.value ||
    tc('status.unknown')

  // Derived flags
  const isActive =
    Boolean(center.active) ||
    statusVal === 'groupingStatusType.active' ||
    center.status?.description === 'Active' ||
    (center.status as { value?: string } | undefined)?.value === 'Active' ||
    center.status?.id === 300
  const isClosed = isCenterClosed(center)
  const isPending =
    statusVal === 'groupingStatusType.pending' ||
    center.status?.description === 'Pending' ||
    center.status?.id === 100
  const hasCal = !!center?.collectionMeetingCalendar // calendar check
  const hasStaff = !!center?.staffId // staff check

  // Derive the active tab from the URL segment after /centers/:id
  const tabSegment = pathname.split(`/centers/${id}/`)[1]?.split('/')[0] ?? ''
  const activeTabLabel = (
    {
      general: t('view.tabs.general'),
      notes: t('view.tabs.notes'),
    } as Record<string, string>
  )[tabSegment]

  // Dropdown menu options
  // Each option names the permission it needs; Dropdown hides the rest.
  const menuOptions: DropdownOption[] = [
    // Activate if pending
    ...(isPending
      ? [
          {
            label: t('view.menu.activate'),
            path: `centers/${center.id}/actions/activate`,
            permission: CENTER_ACTION_PERMISSIONS.activate,
          },
        ]
      : []),

    {
      label: t('view.menu.edit'),
      path: `centers/${center.id}/edit`,
      permission: 'UPDATE_CENTER',
    },

    // Group-related actions
    { label: t('view.menu.addGroup'), path: 'groups', disabled: true },
    {
      label: t('view.menu.manageGroups'),
      permission: 'ASSOCIATEGROUPS_CENTER',
      disabled: true,
    },
    {
      label: t('view.menu.centersSavingApplication'),
      disabled: true,
    },

    // Nested "More" options
    {
      label: t('view.menu.more'),
      children: [
        // Attendance only if a calendar exists
        ...(hasCal
          ? [
              {
                label: t('view.menu.attendance'),
                permission: 'SAVEORUPDATEATTENDANCE_MEETING',
                disabled: true,
              },
            ]
          : []),

        // Assign/unassign staff
        ...(!hasStaff
          ? [
              {
                label: t('view.menu.assignStaff'),
                path: `centers/${center.id}/actions/assign-staff`,
                permission: CENTER_ACTION_PERMISSIONS['assign-staff'],
              },
            ]
          : [
              {
                label: t('view.menu.unassignStaff'),
                permission: 'UNASSIGNSTAFF_GROUP',
                disabled: true,
              },
            ]),

        // Delete only if active
        ...(isActive
          ? [
              {
                label: t('view.menu.delete'),
                permission: 'DELETE_CENTER',
                onClick: () => {
                  if (confirm(t('view.confirmDelete'))) {
                    handleDelete()
                  }
                },
              },
            ]
          : []),

        // Close only if active and not already closed
        ...(isActive && !isClosed
          ? [
              {
                label: t('view.menu.close'),
                path: `centers/${center.id}/actions/close`,
                permission: CENTER_ACTION_PERMISSIONS.close,
              },
            ]
          : []),

        // Attach meeting only if active and no calendar yet
        ...(isActive && !hasCal
          ? [
              {
                label: t('view.menu.attachMeeting'),
                path: `centers/${center.id}/actions/attach-meeting`,
                permission: CENTER_ACTION_PERMISSIONS['attach-meeting'],
              },
            ]
          : []),

        // Disabled history option
        {
          label: t('view.menu.staffAssignmentHistory'),
          path: 'email',
          disabled: true,
        },
      ],
    },
  ]

  return (
    <div className="px-6 py-8 max-w-7xl mx-auto">
      {/* Breadcrumbs */}
      <AppBreadCrumbs
        title={String(center.name)}
        titleLiteral
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/centers' },
          {
            label: String(center.name),
            href: `/centers/${id}/general`,
            literal: true,
          },
          ...(activeTabLabel ? [{ label: activeTabLabel }] : []),
        ]}
      />

      <RouteSuccessMessage className="mt-6" />

      {/* Header card with blue background matching Angular web app */}
      <div className="bg-[#0e77b7] text-white p-6 mt-6 rounded-t-lg flex flex-col sm:flex-row gap-5 items-start justify-between">
        <div className="flex flex-col sm:flex-row gap-5 items-start flex-1 min-w-0 w-full">
          {/* Center image */}
          <div className="w-24 h-24 rounded-md bg-white p-1.5 shrink-0 shadow-sm flex items-center justify-center">
            <img
              src={centerPlaceholder}
              alt={String(center.name)}
              className="w-full h-full object-contain"
            />
          </div>

          <div className="flex-1 min-w-0 w-full">
            {/* Name + Status dot + Badge */}
            <div className="text-lg font-semibold flex flex-wrap items-center gap-2">
              <FontAwesomeIcon
                icon={faCircle}
                title={statusLabel}
                className={`${statusClass} w-2.5 h-2.5`}
              />
              <span>
                {t('view.centerName')} {center.name}
              </span>
              <span
                className={`${statusBadgeClass} rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide`}
              >
                {statusLabel}
              </span>
            </div>

            {/* Aligned two-column details + meeting info grid */}
            <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-4 text-sm">
              <div className="grid grid-cols-[auto_1fr] gap-x-8 gap-y-1.5">
                <span className="font-semibold text-white/95">
                  {t('view.office')}
                </span>
                <span>{center.officeName ?? '—'}</span>

                <span className="font-semibold text-white/95">
                  {t('view.accountNo')}
                </span>
                <span>{center.accountNo ?? '—'}</span>

                <span className="font-semibold text-white/95">
                  {t('view.externalId')}
                </span>
                <span>{center.externalId ?? '—'}</span>

                <span className="font-semibold text-white/95">
                  {t('view.activationDate')}
                </span>
                <span>{formatDate(center.activationDate, i18n.language)}</span>

                <span className="font-semibold text-white/95">
                  {t('view.staff')}
                </span>
                <span>{center.staffName || t('view.unassigned')}</span>
              </div>

              <div className="grid grid-cols-[auto_1fr] gap-x-8 gap-y-1.5 content-start">
                <span className="font-semibold text-white/95">
                  {t('view.nextMeetingOn')}
                </span>
                <span>
                  {formatDate(
                    center.collectionMeetingCalendar
                      ?.nextTenRecurringDates?.[0],
                    i18n.language,
                    t('view.unassigned')
                  )}
                </span>

                <span className="font-semibold text-white/95">
                  {t('view.meetingFrequency')}
                </span>
                <span>
                  {center.collectionMeetingCalendar?.humanReadable ||
                    center.collectionMeetingCalendar?.frequency?.value ||
                    t('view.na')}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Dropdown only if not closed */}
        <div className="flex justify-end shrink-0 self-start">
          {!isClosed && (
            <Dropdown
              name={
                <span className="flex items-center gap-2">
                  <Menu />
                </span>
              }
              options={menuOptions}
            />
          )}
        </div>
      </div>

      {/* Tabs */}
      <AppTabs
        tabs={[
          {
            label: t('view.tabs.general'),
            href: `centers/${center.id}/general`,
          },
          { label: t('view.tabs.notes'), href: `centers/${center.id}/notes` },
        ]}
      />

      {/* Content outlet */}
      <div className="bg-white dark:bg-zinc-800 rounded-b-lg border p-6 border-zinc-200 dark:border-zinc-700 shadow-sm">
        <Outlet context={{ center }} />
      </div>
    </div>
  )
}

export default CentersView
