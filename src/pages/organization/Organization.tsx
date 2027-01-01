/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { getStoredUserDetails } from '@/lib/user-details'
import { canViewBaseTellerEntry } from './base-teller/baseTellerPermissions'

import {
  faArrowDown,
  faCalendarAlt,
  faCheck,
  faCog,
  faDollarSign,
  faEnvelope,
  faHandshake,
  faLock,
  faMoneyBill,
  faMoneyBillWave,
  faPeopleGroup,
  faPen,
  faSitemap,
  faSlidersH,
  faUser,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

const Organization = () => {
  const { t } = useTranslation([
    'organization',
    'common',
    'accounting',
    'auth',
    'products',
  ])

  const canViewBaseTeller = canViewBaseTellerEntry(
    getStoredUserDetails()?.permissions
  )

  // list of organization modules with their icons and paths
  const organizationItems = [
    {
      icon: faSitemap,
      name: t('offices.manage'),
      path: '/organization/offices',
    },
    {
      icon: faCog,
      name: t('currencyConfiguration'),
      path: '/organization/currencies',
    },
    {
      icon: faCalendarAlt,
      name: t('manageHolidays'),
      path: '/organization/holidays',
    },
    {
      icon: faMoneyBill,
      name: t('funds.title'),
      path: '/organization/manage-funds',
    },
    {
      icon: faHandshake,
      name: t('manageLoanOriginators'),
      path: '/organization/loan-originators',
    },
    {
      icon: faUser,
      name: t('manageEmployees'),
      path: '/organization/employees',
    },
    {
      icon: faMoneyBill,
      name: t('bulkLoanReassignment'),
      path: '/organization/bulkloan',
    },
    {
      icon: faPen,
      name: t('standingInstructionsHistory'),
      path: '/organization/instructions-history',
    },
    {
      icon: faMoneyBill,
      name: t('tellerCashierManagement'),
      path: '/organization/tellers',
    },
    ...(canViewBaseTeller
      ? [
          {
            icon: faMoneyBillWave,
            name: t('baseTeller.title'),
            path: '/organization/base-teller',
          },
        ]
      : []),
    {
      icon: faPeopleGroup,
      name: t('investors'),
      path: '/organization/investors',
    },
    {
      icon: faCalendarAlt,
      name: t('workingDays'),
      path: '/organization/working-days',
    },
    {
      icon: faMoneyBill,
      name: t('accounting:fundMapping'),
      path: '/organization/fund-mapping',
    },
    {
      icon: faDollarSign,
      name: t('products:paymentType'),
      path: '/organization/payment-types',
    },
    {
      icon: faLock,
      name: t('auth:user.passwordPreferences'),
      path: '/organization/password-preferences',
    },
    {
      icon: faEnvelope,
      name: t('smsCampaigns'),
      path: '/organization/sms-campaigns',
    },
    {
      icon: faPen,
      name: t('provisioningCriteria.title'),
      path: '/organization/loan-provisioning',
    },
    {
      icon: faSlidersH,
      name: t('adhocQuery'),
      path: '/organization/adhoc-query',
    },
    {
      icon: faCheck,
      name: t('entityDataTableChecks'),
      path: '/organization/data-checks',
    },
    {
      icon: faArrowDown,
      name: t('common:actions.bulkImport'),
      path: '/organization/bulk-import',
    },
  ]

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      {/* breadcrumbs */}
      <AppBreadCrumbs
        showTitle
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('title'), current: true },
        ]}
      />

      {/* organization options grid */}
      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm mt-6">
        <div className="grid grid-cols-1 md:grid-cols-2">
          {organizationItems.map(option => (
            <Link
              key={option.path}
              to={option.path}
              className="flex items-center justify-between px-6 py-4 cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 border-b border-zinc-200 dark:border-zinc-700 transition-all"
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
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}

export default Organization
