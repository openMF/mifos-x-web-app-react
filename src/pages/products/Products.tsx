/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import {
  faBriefcase,
  faMoneyBill,
  faCog,
  faShuffle,
  faArrowDown,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { usePermissions } from '@/hooks/use-permissions'

const Products = () => {
  const navigate = useNavigate()
  const { t } = useTranslation(['products', 'organization', 'common'])
  const { can } = usePermissions()

  // menu items (label + route)
  const productItems = [
    {
      icon: faBriefcase,
      name: t('loanProducts'),
      path: '/products/loan-products',
    },
    { icon: faShuffle, name: t('productsMix'), path: '/products/products-mix' },
    {
      icon: faBriefcase,
      name: t('savingsProducts'),
      path: '/products/saving-products',
    },
    {
      icon: faBriefcase,
      name: t('fixedDepositProducts'),
      path: '/products/fixed-deposit-products',
    },
    {
      icon: faBriefcase,
      name: t('shareProducts'),
      path: '/products/share-products',
    },
    {
      icon: faBriefcase,
      name: t('recurringDepositProducts'),
      path: '/products/recurring-deposit-products',
    },
    { icon: faMoneyBill, name: t('charges'), path: '/products/charges' },
    {
      icon: faCog,
      name: t('organization:manageTaxConfigurations'),
      path: '/products/tax-configurations',
    },
    {
      icon: faMoneyBill,
      name: t('organization:collateralManagement'),
      path: '/products/collaterals',
    },
    {
      icon: faBriefcase,
      name: t('floatingRates'),
      path: '/products/floating-rates',
    },
    {
      icon: faBriefcase,
      name: t('delinquencyBucket'),
      path: '/products/delinquency-bucket-configurations',
    },
    ...(can('READ_WORKINGCAPITALBREACH')
      ? [
          {
            icon: faBriefcase,
            name: t('breachConfigurations.title'),
            path: '/products/breach-configurations',
          },
        ]
      : []),
  ]

  // push to selected route
  const handleClick = (path: string) => navigate(path)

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

      {/* grid of product links */}
      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm mt-6">
        <div className="grid grid-cols-1 md:grid-cols-2">
          {productItems.map(option => (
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

export default Products
