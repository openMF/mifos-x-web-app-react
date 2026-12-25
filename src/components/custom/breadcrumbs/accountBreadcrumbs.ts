/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import i18next, { type ParseKeys } from 'i18next'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'

export interface AccountCrumb {
  label: string
  href?: string
  current?: boolean
}

type OwnerSegment = 'clients' | 'groups' | 'centers'
type AccountSegment =
  | 'loans-accounts'
  | 'savings-accounts'
  | 'shares-accounts'
  | 'recurring-deposits-accounts'

/** Owner prefixes under which an account view route is registered in AppRoutes. */
const ACCOUNT_VIEW_OWNERS: Record<AccountSegment, OwnerSegment[]> = {
  'loans-accounts': ['groups'],
  'savings-accounts': ['clients', 'groups', 'centers'],
  'shares-accounts': ['clients'],
  'recurring-deposits-accounts': ['clients'],
}

type LabelKey = ParseKeys<'common'>

const OWNER_LABELS: Record<OwnerSegment, { list: LabelKey; single: LabelKey }> =
  {
    clients: { list: 'breadcrumbs.clients', single: 'breadcrumbs.client' },
    groups: { list: 'breadcrumbs.groups', single: 'breadcrumbs.group' },
    centers: { list: 'breadcrumbs.centers', single: 'breadcrumbs.center' },
  }

const ACCOUNT_LABELS: Record<AccountSegment, LabelKey> = {
  'loans-accounts': 'breadcrumbs.loanAccount',
  'savings-accounts': 'breadcrumbs.savingsAccount',
  'shares-accounts': 'breadcrumbs.sharesAccount',
  'recurring-deposits-accounts': 'breadcrumbs.recurringDepositAccount',
}

type TabLabelKey = LabelKey | `loans:${ParseKeys<'loans'>}`

/**
 * Tab routes of the loan, savings, shares and recurring deposit account views.
 * Tabs that already have a translation in loans.json use it, so the crumb
 * matches the tab label.
 */
const ACCOUNT_TAB_LABELS: Record<string, TabLabelKey> = {
  general: 'breadcrumbs.tabs.general',
  accountdetail: 'breadcrumbs.tabs.accountDetails',
  'repayment-schedule': 'loans:repaymentSchedule',
  transactions: 'breadcrumbs.tabs.transactions',
  'loan-collateral': 'loans:loanCollateralDetails',
  'term-variations': 'loans:termVariations',
  'loan-documents': 'loans:loanDocuments',
  charges: 'breadcrumbs.tabs.charges',
  documents: 'breadcrumbs.tabs.documents',
  dividends: 'loans:dividends',
  notes: 'breadcrumbs.tabs.notes',
  dashboard: 'breadcrumbs.tabs.dashboard',
  'interest-rate-chart': 'breadcrumbs.tabs.interestRateChart',
  'standing-instructions': 'breadcrumbs.tabs.standingInstructions',
  'delinquency-tags': 'breadcrumbs.tabs.delinquencyTags',
}

const translate = (key: LabelKey) => i18next.t(key, { ns: 'common' })

// A `loans:` prefix picks the loans namespace; other keys are in common
const translateTab = (key: TabLabelKey) => i18next.t(key)

const ACCOUNT_PATH =
  /^\/(clients|groups|centers)\/([^/]+)\/(loans-accounts|savings-accounts|shares-accounts|recurring-deposits-accounts)\/([^/]+)(?:\/actions\/([^/]+)|\/([^/]+))?/

/** Turns a route segment such as `GoodwillCredit` or `Charge-Off` into `Goodwill Credit` / `Charge Off`. */
export const humanizeSegment = (segment: string) =>
  segment
    .replace(/-/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()

export interface AccountBreadcrumbOptions {
  /** Name of the client or group, when the page has already loaded it. */
  ownerLabel?: string
  /** Label for the account crumb (for example the account number), when loaded. */
  accountLabel?: string
  /**
   * Label of the action crumb. A string is used as is; a map is looked up by
   * the `/actions/:segment` part of the URL. Falls back to a readable form of
   * that segment. Ignored on account view pages (no action segment).
   */
  actionLabel?: string | Record<string, string>
}

/**
 * Builds `Home / Clients|Groups / owner / account [/ tab | / action]` from a
 * pathname.
 * Ids are read from the path rather than route params because the loan action
 * routes declare `:id` twice, so `useParams().id` only holds the loan id.
 */
export const buildAccountBreadcrumbs = (
  pathname: string,
  { ownerLabel, accountLabel, actionLabel }: AccountBreadcrumbOptions = {}
): AccountCrumb[] => {
  const match = ACCOUNT_PATH.exec(pathname)
  if (!match) return [{ label: translate('breadcrumbs.home'), href: '/home' }]

  const owner = match[1] as OwnerSegment
  const ownerId = match[2]
  const account = match[3] as AccountSegment
  const accountId = match[4]
  const actionSegment = match[5]
  const tabKey = match[6] ? ACCOUNT_TAB_LABELS[match[6]] : undefined
  const tabLabel = tabKey ? translateTab(tabKey) : undefined

  const hasAccountView = ACCOUNT_VIEW_OWNERS[account].includes(owner)
  const crumbs: AccountCrumb[] = [
    { label: translate('breadcrumbs.home'), href: '/home' },
    { label: translate(OWNER_LABELS[owner].list), href: `/${owner}` },
    {
      label: ownerLabel || translate(OWNER_LABELS[owner].single),
      href: `/${owner}/${ownerId}/general`,
    },
    {
      label: accountLabel || translate(ACCOUNT_LABELS[account]),
      href: hasAccountView
        ? `/${owner}/${ownerId}/${account}/${accountId}/general`
        : undefined,
    },
  ]

  if (tabLabel) crumbs.push({ label: tabLabel })

  if (actionSegment) {
    const label =
      typeof actionLabel === 'string'
        ? actionLabel
        : actionLabel?.[actionSegment]
    crumbs.push({ label: label || humanizeSegment(actionSegment) })
  }

  return crumbs
}

/** Hook form of {@link buildAccountBreadcrumbs} for the current location. */
export const useAccountBreadcrumbs = (
  options: AccountBreadcrumbOptions = {}
): AccountCrumb[] => {
  const { pathname } = useLocation()
  // Subscribes to language changes so the crumbs are rebuilt in the new language
  useTranslation(['common', 'loans'])
  return buildAccountBreadcrumbs(pathname, options)
}
