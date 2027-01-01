/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'

const CheckerInBoxAndTasks = () => {
  const { t } = useTranslation('common')
  const { pathname } = useLocation()
  const tabItems = [
    {
      label: 'Checker Inbox',
      path: '/checker-inbox-and-tasks/checker-inbox',
    },
    {
      label: 'Client Approval',
      path: '/checker-inbox-and-tasks/client-approval',
    },
    {
      label: 'Loan Approval',
      path: '/checker-inbox-and-tasks/loan-approval',
    },
    {
      label: 'Loan Disbursal',
      path: '/checker-inbox-and-tasks/loan-disbursal',
    },
    {
      label: 'Reschedule Loan',
      path: '/checker-inbox-and-tasks/reschedule-loan',
    },
  ]

  // Same prefix match NavLink uses to highlight the active tab
  const activeTab = tabItems.find(
    tab => pathname === tab.path || pathname.startsWith(`${tab.path}/`)
  )

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        title={t('nav.checkerInboxAndTasks')}
        items={[
          { label: t('nav.home'), href: '/home' },
          {
            label: t('nav.checkerInboxAndTasks'),
            href: '/checker-inbox-and-tasks',
          },
          ...(activeTab ? [{ label: activeTab.label }] : []),
        ]}
      />

      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm px-6 py-3">
        <div className="flex justify-between overflow-x-auto border-b border-gray-300 dark:border-zinc-700 mb-6">
          {tabItems.map(tab => (
            <NavLink
              key={tab.path}
              to={tab.path}
              className={({ isActive }) =>
                isActive
                  ? 'whitespace-nowrap shrink-0 text-blue-600 border-b-2 border-blue-600 pb-2 px-3'
                  : 'whitespace-nowrap shrink-0 text-gray-500 border-b-2 border-transparent hover:text-gray-800 hover:border-gray-300 pb-2 px-3'
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </div>
        <div>
          <Outlet />
        </div>
      </div>
    </div>
  )
}

export default CheckerInBoxAndTasks
