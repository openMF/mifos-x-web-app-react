/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowUp, Check, CheckCircle, Undo2 } from 'lucide-react'

import { RunReportsApi, CentersApi } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { formatDate } from '@/lib/date-utils'
import {
  accountStatusDotClass,
  formatMoney,
  groupStatusDotClass,
} from '@/lib/account-format'
import { isClosedAccount } from '@/lib/account-status'
import { SAVINGS_ACTION_PERMISSIONS } from '@/lib/route-permissions'
import { usePermissions } from '@/hooks/use-permissions'
import {
  EMPTY_GROUP_SUMMARY,
  isCenterClosed,
  parseGroupSummaryCounts,
  type CenterGroupMember,
  type ExtendedCenterResponse,
  type ExtendedCenterSavingsAccount,
  type NormalizedGroupSummary,
} from '@/pages/centers/center-types'

import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

const runReportApi = new RunReportsApi(getConfiguration())
const centersApi = new CentersApi(getConfiguration())

const CentersGeneralTab = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { t, i18n } = useTranslation('centers')
  const { t: tc } = useTranslation('common')
  const { can: hasPerm } = usePermissions()
  const outlet = useOutletContext<
    { center?: ExtendedCenterResponse } | undefined
  >()
  const outletCenter = outlet?.center

  // State for summary counts, fallback center/groups, savings accounts, and loading flag
  const [summary, setSummary] =
    useState<NormalizedGroupSummary>(EMPTY_GROUP_SUMMARY)
  const [fetchedCenter, setFetchedCenter] =
    useState<ExtendedCenterResponse | null>(null)
  const [savingAccounts, setSavingAccounts] = useState<
    ExtendedCenterSavingsAccount[]
  >([])
  const [showClosedSavingAccounts, setShowClosedSavingAccounts] =
    useState(false)
  const [loading, setLoading] = useState(true)
  const [accountsLoading, setAccountsLoading] = useState(true)
  const [summaryError, setSummaryError] = useState(false)
  const [accountsError, setAccountsError] = useState(false)

  useEffect(() => {
    let stale = false
    setLoading(true)
    setAccountsLoading(true)
    setSummary({ ...EMPTY_GROUP_SUMMARY })
    setSavingAccounts([])
    setFetchedCenter(null)
    setSummaryError(false)
    setAccountsError(false)
    setShowClosedSavingAccounts(false)

    // Load savings accounts independently so a slow/stalled accounts call never
    // blocks Summary Details, the closed banner, or the Groups table.
    centersApi
      .retrieveGroupAccount(Number(id))
      .then(res => {
        if (stale) return
        const list = Array.from(
          res.data?.savingsAccounts ?? []
        ) as Array<ExtendedCenterSavingsAccount>
        setSavingAccounts(list)
      })
      .catch(e => {
        console.error('Error fetching center accounts', e)
        if (!stale) setAccountsError(true)
      })
      .finally(() => {
        if (!stale) setAccountsLoading(false)
      })
    ;(async () => {
      try {
        const summaryPromise = runReportApi
          .runReport('GroupSummaryCounts', false, {
            params: {
              R_groupId: Number(id),
              genericResultSet: false,
            },
          })
          .then(res => {
            if (!stale) setSummary(parseGroupSummaryCounts(res.data))
          })
          .catch(e => {
            console.error('Error fetching center summary counts', e)
            if (!stale) setSummaryError(true)
          })

        const centerPromise = outletCenter
          ? Promise.resolve()
          : centersApi
              .retrieveOne14(Number(id), undefined, {
                params: { associations: 'groupMembers' },
              })
              .then(res => {
                if (!stale) {
                  setFetchedCenter(res.data as ExtendedCenterResponse)
                }
              })
              .catch(e => {
                console.error('Error fetching center group members', e)
              })

        await Promise.all([summaryPromise, centerPromise])
      } finally {
        if (!stale) setLoading(false)
      }
    })()

    return () => {
      stale = true
    }
  }, [id, outletCenter])

  const activeCenter = outletCenter ?? fetchedCenter ?? undefined
  const groups: CenterGroupMember[] = activeCenter?.groupMembers ?? []
  const isClosed = isCenterClosed(activeCenter)

  const fmtDate = (arr: unknown) =>
    formatDate(arr as number[] | string | undefined, i18n.language)

  const handleRowKeyDown = (
    e: React.KeyboardEvent<HTMLTableRowElement>,
    path: string
  ) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      navigate(path)
    }
  }

  const savingsStatusDot = (acc: ExtendedCenterSavingsAccount) => (
    <span
      className={`inline-block w-3 h-3 rounded-full ${accountStatusDotClass(acc.status)}`}
      title={
        acc.status?.value || acc.status?.description || tc('status.unknown')
      }
    />
  )

  const visibleSavingAccounts = savingAccounts.filter(
    acc => isClosedAccount(acc.status) === showClosedSavingAccounts
  )

  if (loading) return <div>{tc('actions.loading')}</div>

  return (
    <div className="space-y-6 text-black dark:text-white">
      {/* Center Closed Banner */}
      {isClosed && (
        <div
          role="status"
          className="rounded-md border border-zinc-300 bg-zinc-100 px-4 py-3 text-lg font-semibold text-zinc-800 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
        >
          {t('general.centerClosed')}
        </div>
      )}

      {/* Summary Section */}
      <div>
        <h2 className="text-lg font-semibold">{t('general.summaryDetails')}</h2>
        {summaryError ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {t('general.failedToLoadSummary')}
          </p>
        ) : (
          <div className="mt-2 rounded-sm border border-zinc-300 dark:border-zinc-600 px-5 py-4 grid grid-cols-1 md:grid-cols-3 gap-x-8 gap-y-2 text-sm">
            <div className="space-y-1.5">
              <div>
                {t('general.activeClients')} {summary.activeClients}
              </div>
              <div>
                {t('general.activeGroupLoans')} {summary.activeGroupLoans}
              </div>
              <div>
                {t('general.activeClientLoans')} {summary.activeClientLoans}
              </div>
            </div>
            <div className="space-y-1.5">
              <div>
                {t('general.activeGroupBorrowers')}{' '}
                {summary.activeGroupBorrowers}
              </div>
              <div>
                {t('general.activeClientBorrowers')}{' '}
                {summary.activeClientBorrowers}
              </div>
            </div>
            <div className="space-y-1.5">
              <div>
                {t('general.activeOverdueGroupLoans')}{' '}
                {summary.activeOverdueGroupLoans}
              </div>
              <div>
                {t('general.activeOverdueClientLoans')}{' '}
                {summary.activeOverdueClientLoans}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Savings Account Overview */}
      <div>
        <div className="flex justify-between items-center mb-2">
          <h2 className="text-lg font-semibold">
            {t('general.savingsAccountOverview')}
          </h2>
          {!accountsLoading && savingAccounts.length > 0 && (
            <Button
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white cursor-pointer"
              size="sm"
              onClick={() =>
                setShowClosedSavingAccounts(!showClosedSavingAccounts)
              }
            >
              {showClosedSavingAccounts
                ? t('general.viewActiveAccounts')
                : t('general.viewClosedAccounts')}
            </Button>
          )}
        </div>
        <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="px-6 py-4">
                  {t('general.tableAccountNo')}
                </TableHead>
                <TableHead className="px-6 py-4">
                  {t('general.tableProducts')}
                </TableHead>
                <TableHead className="px-6 py-4">
                  {t('general.tableBalance')}
                </TableHead>
                <TableHead className="px-6 py-4">
                  {t('general.tableActions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {accountsLoading && (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="px-6 py-6 text-center text-zinc-500"
                  >
                    {tc('actions.loading')}
                  </TableCell>
                </TableRow>
              )}

              {!accountsLoading &&
                visibleSavingAccounts.map(acc => {
                  const isActive = Boolean(acc.status?.active)
                  const isPending = Boolean(
                    acc.status?.submittedAndPendingApproval
                  )
                  const isApproved =
                    Boolean(
                      acc.status?.approved ||
                      String(acc.status?.value ?? '').toLowerCase() ===
                        'approved'
                    ) &&
                    !isActive &&
                    !isPending

                  return (
                    <TableRow
                      key={acc.id}
                      role="link"
                      tabIndex={0}
                      className="cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1074b9]"
                      onClick={() =>
                        navigate(
                          `/centers/${id}/savings-accounts/${acc.id}/transactions`
                        )
                      }
                      onKeyDown={e =>
                        handleRowKeyDown(
                          e,
                          `/centers/${id}/savings-accounts/${acc.id}/transactions`
                        )
                      }
                    >
                      <TableCell className="px-6 py-4">
                        <span className="inline-flex items-center gap-2">
                          {savingsStatusDot(acc)}
                          <span>{acc.accountNo ?? '-'}</span>
                        </span>
                      </TableCell>
                      <TableCell className="px-6 py-4">
                        {acc.productName ?? '-'}
                      </TableCell>
                      <TableCell className="px-6 py-4">
                        {formatMoney(
                          acc.accountBalance,
                          acc.currency,
                          i18n.language
                        )}
                      </TableCell>
                      <TableCell
                        className="px-6 py-4 space-x-2"
                        onClick={e => e.stopPropagation()}
                      >
                        {isActive &&
                          hasPerm(SAVINGS_ACTION_PERMISSIONS.Deposit) && (
                            <Button
                              size="icon"
                              className="bg-[#1074b9] hover:bg-[#0662a3]"
                              title={t('general.actionDeposit')}
                              aria-label={t('general.actionDeposit')}
                              onClick={() =>
                                navigate(
                                  `/centers/${id}/savings-accounts/${acc.id}/actions/Deposit`
                                )
                              }
                            >
                              <ArrowUp className="w-4 h-4 text-white" />
                            </Button>
                          )}
                        {isActive &&
                          hasPerm(SAVINGS_ACTION_PERMISSIONS.Withdrawal) && (
                            <Button
                              size="icon"
                              className="bg-[#1074b9] hover:bg-[#0662a3]"
                              title={t('general.actionWithdraw')}
                              aria-label={t('general.actionWithdraw')}
                              onClick={() =>
                                navigate(
                                  `/centers/${id}/savings-accounts/${acc.id}/actions/Withdrawal`
                                )
                              }
                            >
                              <ArrowDown className="w-4 h-4 text-white" />
                            </Button>
                          )}
                        {isPending &&
                          hasPerm(SAVINGS_ACTION_PERMISSIONS.Approve) && (
                            <Button
                              size="icon"
                              className="bg-[#1074b9] hover:bg-[#0662a3]"
                              title={t('general.actionApprove')}
                              aria-label={t('general.actionApprove')}
                              onClick={() =>
                                navigate(
                                  `/centers/${id}/savings-accounts/${acc.id}/actions/Approve`
                                )
                              }
                            >
                              <Check className="w-4 h-4 text-white" />
                            </Button>
                          )}
                        {isApproved &&
                          hasPerm(SAVINGS_ACTION_PERMISSIONS.UndoApproval) && (
                            <Button
                              size="icon"
                              className="bg-[#1074b9] hover:bg-[#0662a3]"
                              title={t('general.actionUndoApproval')}
                              aria-label={t('general.actionUndoApproval')}
                              onClick={() =>
                                navigate(
                                  `/centers/${id}/savings-accounts/${acc.id}/actions/UndoApproval`
                                )
                              }
                            >
                              <Undo2 className="w-4 h-4 text-white" />
                            </Button>
                          )}
                        {isApproved &&
                          hasPerm(SAVINGS_ACTION_PERMISSIONS.Activate) && (
                            <Button
                              size="icon"
                              className="bg-[#1074b9] hover:bg-[#0662a3]"
                              title={t('general.actionActivate')}
                              aria-label={t('general.actionActivate')}
                              onClick={() =>
                                navigate(
                                  `/centers/${id}/savings-accounts/${acc.id}/actions/Activate`
                                )
                              }
                            >
                              <CheckCircle className="w-4 h-4 text-white" />
                            </Button>
                          )}
                      </TableCell>
                    </TableRow>
                  )
                })}

              {!accountsLoading && accountsError && (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    role="alert"
                    className="px-6 py-6 text-center text-red-600 dark:text-red-400"
                  >
                    {t('general.failedToLoadSavingsAccounts')}
                  </TableCell>
                </TableRow>
              )}

              {!accountsLoading &&
                !accountsError &&
                visibleSavingAccounts.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="px-6 py-6 text-center text-zinc-500"
                    >
                      {t('general.noSavingsAccounts')}
                    </TableCell>
                  </TableRow>
                )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Groups Table */}
      <div>
        <h2 className="text-lg font-semibold mb-2">{t('general.groups')}</h2>
        <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="px-6 py-4">
                  {t('general.tableAccountNo')}
                </TableHead>
                <TableHead className="px-6 py-4">
                  {t('general.tableGroupName')}
                </TableHead>
                <TableHead className="px-6 py-4">
                  {t('general.tableOfficeName')}
                </TableHead>
                <TableHead className="px-6 py-4 text-right">
                  {t('general.tableSubmittedOn')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {groups.map(g => (
                <TableRow
                  key={g.id}
                  role="link"
                  tabIndex={0}
                  className="cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1074b9]"
                  onClick={() => navigate(`/groups/${g.id}/general`)}
                  onKeyDown={e =>
                    handleRowKeyDown(e, `/groups/${g.id}/general`)
                  }
                >
                  <TableCell className="px-6 py-4">
                    <span
                      className={`inline-block w-3 h-3 rounded-sm mr-2 align-middle ${groupStatusDotClass(g.status)}`}
                      title={
                        g.status?.value ||
                        g.status?.description ||
                        tc('status.unknown')
                      }
                    />
                    <span className="align-middle">{g.accountNo ?? '-'}</span>
                  </TableCell>
                  <TableCell className="px-6 py-4">{g.name ?? '-'}</TableCell>
                  <TableCell className="px-6 py-4">
                    {g.officeName ?? '-'}
                  </TableCell>
                  <TableCell className="px-6 py-4 text-right">
                    {fmtDate(g.timeline?.submittedOnDate)}
                  </TableCell>
                </TableRow>
              ))}

              {groups.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="px-6 py-6 text-center text-zinc-500"
                  >
                    {t('general.noGroups')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  )
}

export default CentersGeneralTab
