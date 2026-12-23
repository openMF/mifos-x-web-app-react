/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
  BreadcrumbPage,
} from '@/components/ui/breadcrumb'
import { SlashIcon } from 'lucide-react'
import { Link } from 'react-router-dom'

interface Crumb {
  label: string
  href?: string
  current?: boolean
  literal?: boolean
}

interface AppBreadCrumbsProps {
  items: Crumb[]
  title?: string
  titleLiteral?: boolean
  showTitle?: boolean
}

const DEFAULT_DOCUMENT_TITLE = 'Mifos X'
const UNREAD_TITLE_BADGE = '● '

const GENERIC_ACTION_LABELS = new Set([
  'create',
  'edit',
  'add',
  'crear',
  'editar',
  'agregar',
  'créer',
  'modifier',
  'ajouter',
  'crea',
  'modifica',
  'aggiungi',
])

const BREADCRUMB_KEYS: Record<string, string> = {
  Home: 'common:nav.home',
  Create: 'common:actions.create',
  Edit: 'common:actions.edit',
  Add: 'common:documents.add',
  View: 'common:tooltips.view',
  System: 'common:nav.system',
  Reports: 'common:nav.reports',
  Users: 'common:nav.users',
  Templates: 'common:nav.templates',
  'Individual Collection Sheet': 'common:nav.individualCollectionSheet',
  'Checker Inbox & Tasks': 'common:nav.checkerInboxAndTasks',
  Clients: 'common:breadcrumbs.clients',
  Client: 'common:breadcrumbs.client',
  Groups: 'common:breadcrumbs.groups',
  Group: 'common:breadcrumbs.group',
  Accounting: 'accounting:title',
  'Accounting Rules': 'accounting:accountingRules',
  'Chart of Accounts': 'accounting:chartOfAccounts',
  'Closing Entries': 'accounting:closingEntries',
  'Provisioning Entries': 'common:activities.provisioningEntries',
  'Account Number Preferences': 'accounting:accountNumberPreferences',
  'Fund Mapping': 'accounting:fundMapping',
  'Financial Activity Mappings': 'common:activities.financialActivityMappings',
  'Frequent Postings': 'common:activities.frequentPostings',
  'Search Journal Entries': 'common:activities.journalEntries',
  'Journal Entries': 'organization:bulkImport.types.journalEntries',
  Transactions: 'common:breadcrumbs.tabs.transactions',
  'Migrate Opening Balances': 'common:breadcrumbs.migrateOpeningBalances',
  'Execute Periodic Accrual Accounting':
    'common:breadcrumbs.executePeriodicAccrualAccounting',
  Organization: 'organization:title',
  'Adhoc Query': 'organization:adhocQuery',
  'Ad Hoc Query': 'organization:adhocQuery',
  'Audit Trails': 'organization:auditTrails',
  'Bulk Loan Reassignment': 'organization:bulkLoanReassignment',
  'Currency Configuration': 'organization:currencyConfiguration',
  'Manage Currencies': 'common:breadcrumbs.manageCurrencies',
  'Manage Employees': 'organization:manageEmployees',
  Employees: 'organization:bulkImport.types.employees',
  'Manage Holidays': 'organization:manageHolidays',
  'Standing Instructions History': 'organization:standingInstructionsHistory',
  Investors: 'organization:investors',
  'Manage Loan Originators': 'organization:manageLoanOriginators',
  'Loan Provisioning Criteria': 'organization:provisioningCriteria.title',
  'Manage Funds': 'organization:funds.title',
  Offices: 'organization:bulkImport.types.offices',
  'Create Office': 'organization:offices.create',
  'Edit Office': 'common:breadcrumbs.editOffice',
  'Password Preferences': 'auth:user.passwordPreferences',
  'Payment Types': 'common:activities.paymentTypes',
  'Create Payment Type': 'common:breadcrumbs.createPaymentType',
  Tellers: 'organization:cashiers.breadcrumbs.tellers',
  Cashiers: 'organization:cashiers.title',
  'Working Days': 'organization:workingDays',
  Products: 'products:title',
  Charges: 'products:charges',
  'Create Charge': 'products:createCharge',
  Collaterals: 'products:collaterals',
  'Create Collateral': 'clients:view.menu.createCollateral',
  'Edit Collateral': 'common:breadcrumbs.editCollateral',
  'Fixed Deposit Products': 'products:fixedDepositProducts',
  'Floating Rates': 'products:floatingRates',
  'Loan Products': 'products:loanProducts',
  'Manage Delinquency Bucket Configurations':
    'products:manageDelinquencyBucketConfigurations',
  'Delinquency Buckets': 'common:activities.delinquencyBuckets',
  'Delinquency Ranges': 'products:delinquencyRanges',
  'Manage Tax Configurations': 'organization:manageTaxConfigurations',
  'Tax Components': 'products:taxComponents',
  'Tax Groups': 'products:taxGroups',
  'Products Mix': 'products:productsMix',
  'Recurring Deposit Products': 'products:recurringDepositProducts',
  'Saving Products': 'products:savingsProducts',
  'Savings Products': 'products:savingsProducts',
  'Share Products': 'products:shareProducts',
  Codes: 'organization:codes',
  'Create Code': 'common:breadcrumbs.createCode',
  'Entity to Entity Mapping': 'organization:entityToEntityMapping',
  'Manage Reports': 'organization:manageReports',
  'Roles and Permissions': 'organization:rolesAndPermissions',
  'Create GL Account': 'common:breadcrumbs.createGlAccount',
  'Edit GL Account': 'common:breadcrumbs.editGlAccount',
  'Create Savings Account': 'common:breadcrumbs.createSavingsAccount',
  'Create Shares Account': 'common:breadcrumbs.createSharesAccount',
  'Create Users': 'common:activities.createUser',
  'Edit User': 'auth:user.editUser',
}

const resolveDocumentTitle = (
  items: Crumb[],
  explicitTitle: string
): string => {
  const lastCrumb = items[items.length - 1]
  const lastLabel = lastCrumb?.label?.trim() || ''
  const isGenericAction =
    !lastCrumb?.literal && GENERIC_ACTION_LABELS.has(lastLabel.toLowerCase())

  if (explicitTitle) {
    if (
      lastLabel &&
      !isGenericAction &&
      lastLabel.toLowerCase() !== explicitTitle.toLowerCase()
    ) {
      return `${explicitTitle} · ${lastLabel}`
    }
    return explicitTitle
  }

  if (!lastLabel) return ''

  if (isGenericAction) {
    const parentLabel = items[items.length - 2]?.label?.trim() || ''
    if (parentLabel) return `${lastLabel} ${parentLabel}`
  }

  return lastLabel
}

export const AppBreadCrumbs = ({
  items,
  title,
  titleLiteral = false,
  showTitle = false,
}: AppBreadCrumbsProps) => {
  const { t } = useTranslation([
    'common',
    'accounting',
    'organization',
    'products',
    'auth',
    'clients',
  ])

  const translateLabel = (label: string, literal?: boolean): string => {
    if (literal) return label
    const trimmed = label.trim()
    if (!Object.prototype.hasOwnProperty.call(BREADCRUMB_KEYS, trimmed)) {
      return label
    }
    const key = BREADCRUMB_KEYS[trimmed]
    if (!key || typeof t !== 'function') return label
    const translated = t(key as never, { defaultValue: label })
    if (typeof translated !== 'string' || !translated || translated === key) {
      return label
    }
    return translated
  }

  const translatedItems = items.map(item => ({
    ...item,
    label: translateLabel(item.label, item.literal),
  }))

  const lastLabel =
    translatedItems[translatedItems.length - 1]?.label?.trim() || ''
  const explicitTitle = title ? translateLabel(title, titleLiteral).trim() : ''
  const headingText = explicitTitle || (showTitle ? lastLabel : '')
  const tabTitle = resolveDocumentTitle(translatedItems, explicitTitle)

  useEffect(() => {
    const badge = document.title.startsWith(UNREAD_TITLE_BADGE)
      ? UNREAD_TITLE_BADGE
      : ''
    document.title = badge + (tabTitle || DEFAULT_DOCUMENT_TITLE)

    return () => {
      const cleanupBadge = document.title.startsWith(UNREAD_TITLE_BADGE)
        ? UNREAD_TITLE_BADGE
        : ''
      document.title = cleanupBadge + DEFAULT_DOCUMENT_TITLE
    }
  }, [tabTitle])

  const breadcrumbNav = (
    <Breadcrumb className="mb-8">
      <BreadcrumbList>
        {translatedItems.map((item, index) => {
          const isLast = index === translatedItems.length - 1
          const isCurrent = item.current ?? isLast

          return [
            <BreadcrumbItem key={`item-${item.label}`}>
              {item.href && !isCurrent ? (
                <BreadcrumbLink
                  asChild
                  className="text-blue-700 hover:text-blue-800 hover:underline dark:text-sky-400 dark:hover:text-sky-300"
                >
                  <Link to={item.href}>{item.label}</Link>
                </BreadcrumbLink>
              ) : (
                <BreadcrumbPage className="font-semibold text-gray-700 dark:text-gray-300">
                  {item.label}
                </BreadcrumbPage>
              )}
            </BreadcrumbItem>,

            !isLast && (
              <BreadcrumbSeparator key={`sep-${item.label}`}>
                <SlashIcon className="h-4 w-4" />
              </BreadcrumbSeparator>
            ),
          ]
        })}
      </BreadcrumbList>
    </Breadcrumb>
  )

  if (!headingText) {
    return breadcrumbNav
  }

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 mb-3">
        {headingText}
      </h1>
      {breadcrumbNav}
    </>
  )
}
