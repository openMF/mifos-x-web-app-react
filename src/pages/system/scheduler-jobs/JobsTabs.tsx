/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { NavLink } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

/** The tabs of System > Manage Jobs; each one is its own route */
const JobsTabs = () => {
  const { t } = useTranslation('organization')
  return (
    <nav
      aria-label={t('manageJobs')}
      className="mb-6 flex gap-6 border-b border-zinc-200 dark:border-zinc-700"
    >
      {[
        { to: '/system/jobs', label: t('jobs.tabs.scheduler') },
        { to: '/system/jobs/workflow', label: t('jobs.tabs.workflow') },
        { to: '/system/jobs/cob', label: t('jobs.tabs.cob') },
      ].map(tab => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end
          className={({ isActive }) =>
            `-mb-px border-b-2 px-1 pb-2 font-medium ${
              isActive
                ? 'border-[#1074b9] text-[#1074b9] dark:border-sky-400 dark:text-sky-400'
                : 'border-transparent text-zinc-600 dark:text-zinc-300'
            }`
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  )
}

export default JobsTabs
