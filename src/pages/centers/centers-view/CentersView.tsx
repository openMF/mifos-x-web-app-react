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
import type { ExtendedCenterResponse } from '@/pages/centers/center-types'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import RouteSuccessMessage from '@/components/custom/route-success-message/RouteSuccessMessage'
import { Building2, Menu, Pencil } from 'lucide-react'
import AppTabs from '@/components/custom/tabs/AppTabs'
import Dropdown from '@/components/custom/navbar/Dropdown'
import type { DropdownOption } from '@/components/custom/navbar/dropdown-options'
import { CENTER_ACTION_PERMISSIONS } from '@/lib/route-permissions'
import { getCalendarFrequencyLabel } from '@/pages/centers/centers-view/center-actions/center-meeting-utils'
import { usePermissions } from '@/hooks/use-permissions'
import { useTranslation } from 'react-i18next'
import { formatDate } from '@/lib/date-utils'

// API instance
const centersApi = new CentersApi(getConfiguration())

const CentersView = () => {
  const navigate = useNavigate()
  const { id } = useParams()
  const { t, i18n } = useTranslation('centers')
  const { t: tc } = useTranslation('common')
  const { pathname } = useLocation()
  const { can } = usePermissions()

  // State to hold center details
  const [center, setCenter] = useState<ExtendedCenterResponse>()
  const [fetchError, setFetchError] = useState(false)

  // Fetch center details on mount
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

  // Map backend status codes to Tailwind colors
  const statusVal = center.status?.code
  const statusColorMap: Record<string, string> = {
    'groupingStatusType.active': 'text-green-400',
    'groupingStatusType.pending': 'text-yellow-400',
    'groupingStatusType.inactive': 'text-orange-400',
    'groupingStatusType.closed': 'text-zinc-400',
  }
  const statusClass = statusColorMap[statusVal ?? ''] ?? 'text-zinc-400'

  // Derived flags
  const isActive =
    Boolean(center.active) ||
    statusVal === 'groupingStatusType.active' ||
    center.status?.description === 'Active' ||
    (center.status as { value?: string } | undefined)?.value === 'Active' ||
    center.status?.id === 300
  const isClosed =
    statusVal === 'groupingStatusType.closed' ||
    center.status?.description === 'Closed' ||
    (center.status as { value?: string } | undefined)?.value === 'Closed' ||
    center.status?.id === 600
  const isPending =
    statusVal === 'groupingStatusType.pending' ||
    center.status?.description === 'Pending' ||
    center.status?.id === 100
  const statusValue = (center.status as { value?: string } | undefined)?.value
  const isStatusActive =
    statusValue !== undefined ? statusValue === 'Active' : isActive
  const calendar = center.collectionMeetingCalendar
  const hasCal = Boolean(calendar) // calendar check
  const hasStaff = !!center?.staffId // staff check
  const nextMeetingRaw = calendar?.nextTenRecurringDates?.[0]
  const nextMeetingLabel = nextMeetingRaw
    ? formatDate(nextMeetingRaw, i18n.language, t('view.unassigned'))
    : t('view.unassigned')
  const meetingFrequencyLabel = calendar?.frequency
    ? getCalendarFrequencyLabel(calendar.frequency, t).toLowerCase() ||
      tc('actions.na')
    : tc('actions.na')
  const isCurrentCenter = center.id === Number(id)
  const canEditMeeting =
    isCurrentCenter &&
    (calendar?.nextTenRecurringDates?.length ?? 0) > 0 &&
    calendar?.entityType?.value === 'CENTERS' &&
    center.hierarchy === `.${center.id}.` &&
    calendar?.id != null &&
    can('UPDATE_MEETING')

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
      path: 'centers',
      permission: 'ASSOCIATEGROUPS_CENTER',
    },
    {
      label: t('view.menu.centersSavingApplication'),
      path: 'accounting',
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
                path: 'pdf',
                permission: 'SAVEORUPDATEATTENDANCE_MEETING',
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
                path: 'email',
                permission: 'UNASSIGNSTAFF_GROUP',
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
        ...(isStatusActive && !hasCal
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

      {/* Header card with blue background */}
      <div className="bg-[#0e77b7] text-white p-6 mt-6 rounded-t-lg flex justify-between items-start relative">
        <div className="space-y-2">
          {/* Icon */}
          <Building2 className="text-white w-10 h-10" />

          {/* Name + Status */}
          <div className="text-xl font-semibold flex items-center gap-2">
            <FontAwesomeIcon
              icon={faCircle}
              title={statusVal || tc('status.unknown')}
              className={`${statusClass} w-3 h-3`}
            />
            <span>
              {t('view.centerName')} {center.name}
            </span>
          </div>

          {/* Info fields */}
          <div>
            {t('view.accountNo')} {center.accountNo ?? '—'}
          </div>
          <div>
            {t('view.office')} {center.officeName}
          </div>
          <div>
            {t('view.externalId')} {center.externalId ?? '—'}
          </div>
          <div>
            {t('view.activationDate')}{' '}
            {formatDate(center.activationDate, i18n.language)}
          </div>
        </div>

        <div className="flex flex-col h-full">
          {/* Dropdown only if not closed */}
          <div className="flex justify-end">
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

          {/* Meeting info */}
          <div className="mt-30 bg-[#0662a3] px-4 py-2 rounded-md text-sm font-medium text-white">
            <div className="flex items-center justify-between gap-2">
              <span>
                {t('view.nextMeetingOn')} {nextMeetingLabel}
              </span>
              {canEditMeeting && (
                <button
                  type="button"
                  aria-label={t('view.editMeeting')}
                  title={t('view.editMeeting')}
                  onClick={() =>
                    navigate(
                      `/centers/${center.id}/actions/edit-meeting?calendarId=${calendar?.id}`
                    )
                  }
                  className="p-1 rounded hover:bg-[#0e77b7] text-white transition cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              )}
            </div>
            <div>
              {t('view.meetingFrequency')} {meetingFrequencyLabel}
            </div>
          </div>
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
        <Outlet />
      </div>
    </div>
  )
}

export default CentersView
