/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faTable,
  faList,
  faKey,
  faProjectDiagram,
  faAnchor,
  faRoad,
  faFileAlt,
  faCreditCard,
  faFileWord,
  faClock,
  faCogs,
  faTools,
  faUsers,
  faTachometerAlt,
  faInfoCircle,
  faArrowDown,
  faBuilding,
} from '@fortawesome/free-solid-svg-icons'
import { envConfig } from '@/lib/env-config'

const System = () => {
  const navigate = useNavigate()
  const { t } = useTranslation(['organization', 'common', 'accounting', 'auth'])

  // List of system options with labels, icons, and paths
  const systemItems = [
    {
      icon: faTable,
      name: t('manageDataTables'),
      path: '/system/data-tables',
    },
    {
      icon: faCreditCard,
      name: t('auditTrails'),
      path: '/system/audit-trails',
    },
    { icon: faList, name: t('manageCodes'), path: '/system/codes' },
    { icon: faFileWord, name: t('manageReports'), path: '/system/reports' },
    {
      icon: faKey,
      name: t('manageRolesAndPermissions'),
      path: '/system/roles-and-permissions',
    },
    { icon: faClock, name: t('manageJobs'), path: '/system/jobs' },
    {
      icon: faProjectDiagram,
      name: t('configureMakerCheckerTasks'),
      path: '/system/maker-checker',
    },
    {
      icon: faCogs,
      name: t('configurations'),
      path: '/system/configurations',
    },
    { icon: faAnchor, name: t('manageHooks'), path: '/system/hooks' },
    {
      icon: faKey,
      name: t('accounting:accountNumberPreferences'),
      path: '/system/account-number-preferences',
    },
    {
      icon: faRoad,
      name: t('entityToEntityMapping'),
      path: '/system/entity-mapping',
    },
    {
      icon: faTools,
      name: t('externalServices'),
      path: '/system/external-services',
    },
    {
      icon: faFileAlt,
      name: t('manageSurveys'),
      path: '/system/surveys',
      disabled: true,
    },
    {
      icon: faKey,
      name: t('auth:user.twoFactorAuthentication'),
      path: '/system/two-factor-auth',
    },
    {
      icon: faAnchor,
      name: t('manageExternalEvents'),
      path: '/system/external-events',
    },
    { icon: faUsers, name: t('aboutUs.title'), path: '/system/about-us' },
    {
      icon: faTachometerAlt,
      name: t('manageDashboards.title'),
      path: '/system/manage-dashboards',
    },
    {
      icon: faInfoCircle,
      name: t('systemInformation.title'),
      path: '/system/system-information',
    },
    ...(envConfig.enableTenantManagement
      ? [
          {
            icon: faBuilding,
            name: t('tenantManagement.title'),
            path: '/system/tenant-management',
          },
        ]
      : []),
  ]

  // Navigate to selected system page
  const handleClick = (path: string) => {
    navigate(path)
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      {/* Breadcrumb navigation */}
      <AppBreadCrumbs
        showTitle
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('common:nav.system'), current: true },
        ]}
      />

      {/* System options grid */}
      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm mt-6">
        <div className="grid grid-cols-1 md:grid-cols-2">
          {systemItems.map(option => (
            <div
              key={option.path}
              onClick={() => handleClick(option.path)}
              className="flex items-center justify-between px-6 py-4 cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700 border-b border-zinc-200 dark:border-zinc-700 transition-all"
            >
              <div className="flex items-center gap-4">
                <FontAwesomeIcon
                  icon={option.icon}
                  className="text-zinc-700 dark:text-zinc-300 w-4 h-4"
                />
                <span className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
                  {option.name}
                </span>
              </div>
              <FontAwesomeIcon
                icon={faArrowDown}
                className="text-zinc-500 dark:text-zinc-300 w-3 h-3"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default System
