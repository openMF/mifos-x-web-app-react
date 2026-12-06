/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useAccountBreadcrumbs } from '@/components/custom/breadcrumbs/accountBreadcrumbs'
import Dropdown from '@/components/custom/navbar/Dropdown'
import AppTabs from '@/components/custom/tabs/AppTabs'
import { Button } from '@/components/ui/button'

import {
  SavingsAccountApi,
  type SavingsAccountData,
  type SavingsAccountStatusEnumData,
} from '@/fineract-api'
import { useRequestTarget } from '@/hooks/use-request-target'
import { envConfig } from '@/lib/env-config'
import { getConfiguration } from '@/lib/fineract-openapi'
import { ErrorMessage } from '@/pages/loans/loans-view/loan-view-components'

import { faCircle, faMoneyBill } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Menu } from 'lucide-react'

import {
  buildSavingsMenu,
  savingsAccountBasePath,
  type SavingsAccountSubStatus,
} from '../saving-account-actions/savings-account-menu'
import type { SavingsViewContext } from './savings-view-shared'

const savingsApi = new SavingsAccountApi(getConfiguration())

const SavingsAccountView = () => {
  const { groupId, accountId } = useParams()
  const { pathname } = useLocation()
  const { t } = useTranslation('savings')
  const [acct, setAcct] = useState<SavingsAccountData | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  // a tab changed the account shown. Kept here, so it outlasts the tab and a
  // failed reload; only a successful one clears it.
  const [outOfDate, setOutOfDate] = useState(false)
  // charge actions on their way, by account and charge. The ref refuses a
  // second one at once, the state disables its buttons.
  const chargesSent = useRef(new Set<string>())
  const [busyCharges, setBusyCharges] = useState<string[]>([])
  // only the latest request may set the account, so a slow answer for the
  // account shown before can't replace the current one
  const requestId = useRef(0)
  // the account shown now: a tab's action can finish after the user moved to
  // another account, and its reload must not bring the old one back
  const shownAccountId = useRef(accountId)
  const { targetChanged, isSameTarget } = useRequestTarget()

  // Fetch savings account details on mount / when accountId changes, and
  // again when a tab changed the account (for example after paying a charge).
  // Resolves to false when the account could not be loaded.
  const load = useCallback(async () => {
    if (!accountId || !isSameTarget()) return false
    if (accountId !== shownAccountId.current) return true
    const id = ++requestId.current
    try {
      const res = await savingsApi.retrieveOne25(
        Number(accountId),
        undefined,
        undefined,
        'all'
      )
      if (id !== requestId.current) return true
      setAcct(res.data)
      setOutOfDate(false)
      setLoadFailed(false)
      return true
    } catch (err) {
      console.error('Failed to fetch savings account', err)
      if (id === requestId.current) setLoadFailed(true)
      return false
    }
  }, [accountId, isSameTarget])

  useEffect(() => {
    shownAccountId.current = accountId
    // another account: don't keep showing (or acting on) the previous one
    setAcct(null)
    setOutOfDate(false)
    setLoadFailed(false)
    load()
  }, [accountId, load])

  // Extract status info safely
  const s: SavingsAccountStatusEnumData = acct?.status || {}
  const statusVal = String(s.value ?? '').toLowerCase()

  const inArrears = Boolean((acct as Record<string, unknown> | null)?.inArrears)
  const isActive = Boolean(s.active || statusVal === 'active')
  const isApproved = Boolean(
    (s.approved && !s.active) || statusVal === 'approved'
  )
  const isPending = Boolean(
    s.submittedAndPendingApproval || statusVal.includes('pending')
  )

  // Pick status color for dot indicator
  const statusColor = inArrears
    ? 'text-yellow-400'
    : isActive
      ? 'text-green-400'
      : isApproved
        ? 'text-blue-500'
        : isPending
          ? 'text-orange-400'
          : 'text-zinc-400'

  // Basic info fields
  const productName = acct?.savingsProductName ?? '—'
  const accountNo = acct?.accountNo ?? '—'
  const holderName = acct?.groupName ?? acct?.clientName ?? '—'
  const breadcrumbs = useAccountBreadcrumbs({
    ownerLabel: acct?.groupName ?? acct?.clientName,
    accountLabel: acct?.accountNo,
  })

  // Links stay under the client or group that owns the account
  const base =
    savingsAccountBasePath(pathname) ??
    `groups/${groupId}/savings-accounts/${accountId}`

  // Build action menu items
  const subStatus = ((acct as { subStatus?: SavingsAccountSubStatus } | null)
    ?.subStatus ?? {}) as SavingsAccountSubStatus
  const actions = buildSavingsMenu(
    s,
    subStatus,
    base,
    key => t(`menu.${key}`),
    Boolean(acct?.clientId),
    Boolean(acct?.clientId) && envConfig.interbankTransfersEnabled
  )

  // Tab navigation for sub-sections, as in the Angular web app: Standing
  // Instructions only for a client's account
  const tabs = [
    { label: t('tabs.general'), href: `${base}/general` },
    { label: t('tabs.dashboard'), href: `${base}/dashboard` },
    { label: t('tabs.transactions'), href: `${base}/transactions` },
    { label: t('tabs.charges'), href: `${base}/charges` },
    { label: t('tabs.documents'), href: `${base}/documents` },
    { label: t('tabs.notes'), href: `${base}/notes` },
    ...(acct?.clientId
      ? [
          {
            label: t('tabs.standingInstructions'),
            href: `${base}/standing-instructions`,
          },
        ]
      : []),
  ]
  const chargeKey = (chargeId?: number) => `${accountId}:${chargeId}`
  const context: SavingsViewContext = {
    account: acct ?? undefined,
    reload: load,
    // an action can finish after the user moved to another account
    markOutOfDate: () => {
      if (accountId === shownAccountId.current) setOutOfDate(true)
    },
    outOfDate,
    beginCharge: chargeId => {
      const key = chargeKey(chargeId)
      if (chargesSent.current.has(key)) return false
      chargesSent.current.add(key)
      setBusyCharges([...chargesSent.current])
      return true
    },
    endCharge: chargeId => {
      chargesSent.current.delete(chargeKey(chargeId))
      setBusyCharges([...chargesSent.current])
    },
    isChargeBusy: chargeId => busyCharges.includes(chargeKey(chargeId)),
    loadFailed,
    isSameTarget,
  }

  if (targetChanged)
    return (
      <div className="min-h-screen px-6 py-10">
        <AppBreadCrumbs items={breadcrumbs} />
        <div className="max-w-7xl mx-auto mt-6">
          <ErrorMessage>{t('view.targetChanged')}</ErrorMessage>
        </div>
      </div>
    )

  return (
    <div className="min-h-screen px-6 py-10">
      {/* Breadcrumb navigation at the top */}
      <AppBreadCrumbs
        items={breadcrumbs}
        title={breadcrumbs[3]?.label}
        titleLiteral
      />

      {/* Outer card container with blue header and tabs */}
      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm overflow-hidden max-w-7xl mx-auto mt-6">
        {/* Blue header section with icon, status dot, and account info */}
        <div className="bg-[#0e77b7] text-white p-6 flex justify-between items-start">
          <div className="space-y-2">
            <FontAwesomeIcon
              icon={faMoneyBill}
              className="text-black w-10 h-10"
            />
            <div className="text-xl font-semibold flex items-center gap-2">
              <FontAwesomeIcon
                icon={faCircle}
                className={`${statusColor} w-3 h-3`}
              />
              <span>Savings Account</span>
            </div>
            <div>Product: {productName}</div>
            <div>Account No: {accountNo}</div>
            <div>Holder: {holderName}</div>

            {/* Show balances only if not rejected/pending */}
            {!(s.rejected || s.submittedAndPendingApproval) && (
              <div className="mt-3 grid max-w-md grid-cols-2 text-sm">
                <div>Current Balance</div>
                <div className="text-right">
                  {acct?.summary?.accountBalance}
                </div>
                <div>Available Balance</div>
                <div className="text-right">
                  {acct?.summary?.availableBalance}
                </div>
              </div>
            )}
          </div>

          {/* Actions dropdown */}
          <div className="flex flex-col">
            <Dropdown
              name={
                <span className="flex items-center gap-2">
                  <Menu />
                </span>
              }
              options={
                actions.length
                  ? actions
                  : [{ label: t('menu.noActions'), disabled: true }]
              }
            />
          </div>
        </div>

        {/* Tabs for sub-sections */}
        <AppTabs tabs={tabs} />

        {/* Nested routes rendered here */}
        <div className="space-y-4 p-6">
          {loadFailed && (
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <ErrorMessage>
                  {acct ? t('view.refreshFailed') : t('view.loadFailed')}
                </ErrorMessage>
              </div>
              <Button variant="outline" onClick={() => load()}>
                {t('buttons.retry')}
              </Button>
            </div>
          )}
          {/* keyed by account, so a tab's open dialog or form for one account
              never carries over to another; a refresh of the same account
              keeps it */}
          <Outlet key={accountId} context={context} />
        </div>
      </div>
    </div>
  )
}

export default SavingsAccountView
