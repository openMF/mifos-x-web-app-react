/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useNavigate, useOutletContext, useParams } from 'react-router-dom'

import {
  GroupsApi,
  RunReportsApi,
  type GetGroupsGroupIdAccountsLoanAccounts,
  type GetGroupsGroupIdAccountsResponse,
  type GetGroupsGroupIdAccountsSavingAccounts,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { formatDate } from '@/lib/date-utils'
import { isClosedAccount } from '@/lib/account-status'
import type { ExtendedGroupResponse } from '@/pages/groups/types'
import { useTranslation } from 'react-i18next'

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Check, Undo2, ArrowUp, ArrowDown, CheckCircle } from 'lucide-react'

const runReportApi = new RunReportsApi(getConfiguration())
const accountApi = new GroupsApi(getConfiguration())

/**
 * Fields Fineract sends for each account on /groups/{id}/accounts that the
 * generated types leave out.
 */
interface AccountSummary {
  currency?: { code?: string; decimalPlaces?: number }
  timeline?: { closedOnDate?: number[] | string }
  loanType?: { code?: string; value?: string }
  originalLoan?: number
  loanBalance?: number
  amountPaid?: number
  accountBalance?: number
  lastActiveTransactionDate?: number[] | string
}

/**
 * A row of /groups/{id}/gsimaccounts or /glimaccounts. The generated client
 * types both responses as a string.
 */
interface ParentAccount {
  gsimId?: number
  glimId?: number
  accountNumber?: string
  parentBalance?: number
  parentPrincipalAmount?: number
  savingsStatus?: string
  loanStatus?: string
  childGSIMAccounts?: ChildAccount[]
  childGLIMAccounts?: ChildAccount[]
}

interface ChildAccount {
  productName?: string
  currency?: AccountSummary['currency']
}

// Fineract sends the parent status as an enum name, e.g. SUBMITTED_AND_PENDING_APPROVAL
const parentStatus = (status?: string) =>
  status
    ? status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, ' ')
    : '—'

const memberStatusColor = (code?: string) =>
  code === 'clientStatusType.active'
    ? 'bg-green-500'
    : code === 'clientStatusType.pending'
      ? 'bg-yellow-500'
      : 'bg-zinc-400'

const GroupsGeneralTab = () => {
  const navigate = useNavigate()
  const { id } = useParams()
  const { t, i18n } = useTranslation('groups')
  const { t: tc } = useTranslation('common')

  // State for summary data and accounts
  const [summary, setSummary] = useState<Record<string, unknown>>({})
  const [accounts, setAccounts] =
    useState<GetGroupsGroupIdAccountsResponse | null>(null)

  const [gsimAccounts, setGsimAccounts] = useState<ParentAccount[]>([])
  const [glimAccounts, setGlimAccounts] = useState<ParentAccount[]>([])

  // toggles for showing closed accounts
  const [showClosedLoanAccounts, setShowClosedLoanAccounts] = useState(false)
  const [showClosedSavingAccounts, setShowClosedSavingAccounts] =
    useState(false)

  // fetch group summary + accounts when component mounts / id changes
  useEffect(() => {
    // set when the group changes, so a slow reply for the old one is dropped
    let stale = false
    ;(async () => {
      try {
        const [summaryRes, accountsRes] = await Promise.all([
          runReportApi.runReport('GroupSummaryCounts', false, {
            params: { R_groupId: Number(id), genericResultSet: false },
          }),
          accountApi.retrieveAccounts(Number(id)),
        ])
        if (stale) return
        setSummary(
          (summaryRes.data?.data?.[0] as unknown as Record<string, unknown>) ??
            {}
        )
        setAccounts(accountsRes.data)
      } catch (e) {
        console.error('Failed to load group details', e)
      }
    })()

    // GSIM and GLIM have their own endpoints; a table stays hidden if its call fails
    setGsimAccounts([])
    setGlimAccounts([])
    accountApi
      .retrieveGsimAccounts(Number(id))
      .then(res => {
        if (stale) return
        const data = res.data as unknown
        setGsimAccounts(Array.isArray(data) ? (data as ParentAccount[]) : [])
      })
      .catch(e => console.error('Failed to load GSIM accounts', e))
    accountApi
      .retrieveglimAccounts(Number(id))
      .then(res => {
        if (stale) return
        const data = res.data as unknown
        setGlimAccounts(Array.isArray(data) ? (data as ParentAccount[]) : [])
      })
      .catch(e => console.error('Failed to load GLIM accounts', e))

    return () => {
      stale = true
    }
  }, [id])

  // client members come from the group loaded by GroupsView
  const outlet = useOutletContext<
    { group?: ExtendedGroupResponse } | undefined
  >()
  const clientMembers = outlet?.group?.clientMembers ?? []

  // organize accounts from response
  const loanAccounts = Array.from(accounts?.loanAccounts ?? []) as Array<
    GetGroupsGroupIdAccountsLoanAccounts & AccountSummary
  >
  const savingAccounts = Array.from(accounts?.savingsAccounts ?? []) as Array<
    GetGroupsGroupIdAccountsSavingAccounts & AccountSummary
  >

  /** An amount in its account's currency, e.g. $1,000.00, or "—". */
  const money = (value: unknown, currency?: AccountSummary['currency']) => {
    if (typeof value !== 'number') return '—'
    const digits = currency?.decimalPlaces ?? 2
    const options = {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }
    try {
      return new Intl.NumberFormat(i18n.language, {
        ...options,
        style: 'currency',
        currency: currency?.code,
      }).format(value)
    } catch {
      // no currency, or a code Intl does not know
      return new Intl.NumberFormat(i18n.language, options).format(value)
    }
  }

  // helper to render status dot based on account status flags
  const statusDot = (acc: { status?: unknown }) => (
    <span
      className={`inline-block w-3 h-3 rounded-full ${
        (acc.status as Record<string, unknown> | undefined)?.active
          ? 'bg-green-500'
          : (acc.status as Record<string, unknown> | undefined)
                ?.submittedAndPendingApproval
            ? 'bg-yellow-500'
            : isClosedAccount(
                  acc.status as { closed?: boolean; code?: string } | undefined
                )
              ? 'bg-zinc-400'
              : 'bg-sky-500'
      }`}
      title={
        ((acc.status as Record<string, unknown> | undefined)
          ?.value as string) || tc('status.unknown')
      }
    />
  )

  return (
    <div className="space-y-6 text-black dark:text-white">
      {/*Summary section*/}
      <div>
        <h2 className="text-lg font-semibold">{t('general.groupDetails')}</h2>
        <div>
          {t('general.activeClients')}{' '}
          {String(summary?.['Active Clients'] ?? 0)}
        </div>
        <div>
          {t('general.activeGroupBorrowers')}{' '}
          {String(summary?.['Active Group Borrowers'] ?? 0)}
        </div>
        <div>
          {t('general.activeGroupLoans')}{' '}
          {String(summary?.['Active Group Loans'] ?? 0)}
        </div>
        <div>
          {t('general.activeClientBorrowers')}{' '}
          {String(summary?.['Active Client Borrowers'] ?? 0)}
        </div>
        <div>
          {t('general.activeClientLoans')}{' '}
          {String(summary?.['Active Client Loans'] ?? 0)}
        </div>
        <div>
          {t('general.activeOverdueClientLoans')}{' '}
          {String(summary?.['Active Overdue Client Loans'] ?? 0)}
        </div>
        <div>
          {t('general.activeOverdueGroupLoans')}{' '}
          {String(summary?.['Active Overdue Group Loans'] ?? 0)}
        </div>
      </div>

      {/*Client Members*/}
      <div>
        <h2 className="text-lg font-semibold mb-2">
          {t('general.clientMembers')}
        </h2>
        <div className="bg-white dark:bg-zinc-800 rounded-lg border shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('general.tableName')}</TableHead>
                <TableHead>{t('general.tableAccountNo')}</TableHead>
                <TableHead>{t('general.tableOffice')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {clientMembers.map(client => (
                <TableRow
                  key={client.id}
                  onClick={() => navigate(`/clients/${client.id}/general`)}
                  className="cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700"
                >
                  <TableCell className="flex items-center gap-2">
                    <span
                      className={`inline-block w-3 h-3 rounded-sm ${memberStatusColor(
                        client.status?.code
                      )}`}
                      title={client.status?.value || tc('status.unknown')}
                    />
                    <span>{client.displayName}</span>
                  </TableCell>
                  <TableCell>{client.accountNo}</TableCell>
                  <TableCell>{client.officeName}</TableCell>
                </TableRow>
              ))}
              {clientMembers.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={3}
                    className="py-6 text-center text-zinc-500"
                  >
                    {outlet?.group
                      ? t('manageMembers.noMembers')
                      : tc('actions.loading')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/*Loan Accounts*/}
      <div>
        <div className="flex justify-between items-center mb-2">
          <h2 className="text-lg font-semibold">{t('general.loanAccounts')}</h2>
          {loanAccounts.length > 0 && (
            <Button
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white cursor-pointer"
              size="sm"
              onClick={() => setShowClosedLoanAccounts(!showClosedLoanAccounts)}
            >
              {showClosedLoanAccounts
                ? t('general.viewActiveAccounts')
                : t('general.viewClosedAccounts')}
            </Button>
          )}
        </div>

        <div className="bg-white dark:bg-zinc-800 rounded-lg border shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('general.tableAccountNo')}</TableHead>
                <TableHead>{t('general.tableLoanAccount')}</TableHead>
                <TableHead>{t('general.tableOriginalLoan')}</TableHead>
                <TableHead>{t('general.tableLoanBalance')}</TableHead>
                <TableHead>{t('general.tableAmountPaid')}</TableHead>
                <TableHead>{t('general.tableType')}</TableHead>
                {showClosedLoanAccounts && (
                  <TableHead>{t('general.tableClosedDate')}</TableHead>
                )}
                <TableHead>{t('general.tableActions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loanAccounts
                .filter(
                  l => isClosedAccount(l.status) === showClosedLoanAccounts
                )
                .map(acc => (
                  <TableRow
                    key={acc.id}
                    onClick={() =>
                      navigate(`/groups/${id}/loans-accounts/${acc.id}/general`)
                    }
                    className="cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700"
                  >
                    <TableCell className="flex items-center gap-2">
                      {statusDot(acc)}
                      <span>{acc.accountNo}</span>
                    </TableCell>
                    <TableCell>{acc.productName}</TableCell>
                    <TableCell>
                      {money(acc.originalLoan, acc.currency)}
                    </TableCell>
                    <TableCell>
                      {money(acc.loanBalance, acc.currency)}
                    </TableCell>
                    <TableCell>{money(acc.amountPaid, acc.currency)}</TableCell>
                    <TableCell>
                      {acc.loanType?.value ?? acc.loanType?.code ?? '—'}
                    </TableCell>
                    {showClosedLoanAccounts && (
                      <TableCell>
                        {formatDate(acc.timeline?.closedOnDate)}
                      </TableCell>
                    )}
                    <TableCell
                      onClick={e => e.stopPropagation()}
                      className="space-x-2"
                    >
                      {acc.status?.active && (
                        <Button
                          size="icon"
                          className="bg-[#1074b9] hover:bg-[#0662a3]"
                        >
                          <Check className="w-4 h-4 text-white" />
                        </Button>
                      )}
                      {acc.status?.pendingApproval && (
                        <Button
                          size="icon"
                          className="bg-[#1074b9] hover:bg-[#0662a3]"
                        >
                          <Check className="w-4 h-4 text-white" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </div>
      </div>

      {/*GSIM Accounts*/}
      {gsimAccounts.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold mb-2">
            {t('general.gsimAccountOverview')}
          </h2>
          <div className="bg-white dark:bg-zinc-800 rounded-lg border shadow-sm">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('general.tableGsimId')}</TableHead>
                  <TableHead>{t('general.tableAccountNumber')}</TableHead>
                  <TableHead>{t('general.tableProduct')}</TableHead>
                  <TableHead>{t('general.tableBalance')}</TableHead>
                  <TableHead>{t('general.tableStatus')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {gsimAccounts.map(acc => (
                  <TableRow key={acc.gsimId}>
                    <TableCell>{acc.gsimId}</TableCell>
                    <TableCell>{acc.accountNumber ?? '—'}</TableCell>
                    <TableCell>
                      {acc.childGSIMAccounts?.[0]?.productName ?? '—'}
                    </TableCell>
                    <TableCell>
                      {money(
                        acc.parentBalance,
                        acc.childGSIMAccounts?.[0]?.currency
                      )}
                    </TableCell>
                    <TableCell>{parentStatus(acc.savingsStatus)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/*GLIM Accounts*/}
      {glimAccounts.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold mb-2">
            {t('general.glimLoansOverview')}
          </h2>
          <div className="bg-white dark:bg-zinc-800 rounded-lg border shadow-sm">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('general.tableGlimId')}</TableHead>
                  <TableHead>{t('general.tableAccountNumber')}</TableHead>
                  <TableHead>{t('general.tableProduct')}</TableHead>
                  <TableHead>{t('general.tableOriginalLoan')}</TableHead>
                  <TableHead>{t('general.tableStatus')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {glimAccounts.map(acc => (
                  <TableRow key={acc.glimId}>
                    <TableCell>{acc.glimId}</TableCell>
                    <TableCell>{acc.accountNumber ?? '—'}</TableCell>
                    <TableCell>
                      {acc.childGLIMAccounts?.[0]?.productName ?? '—'}
                    </TableCell>
                    <TableCell>
                      {money(
                        acc.parentPrincipalAmount,
                        acc.childGLIMAccounts?.[0]?.currency
                      )}
                    </TableCell>
                    <TableCell>{parentStatus(acc.loanStatus)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/*Saving Accounts*/}
      <div>
        <div className="flex justify-between items-center mb-2">
          <h2 className="text-lg font-semibold">
            {t('general.savingAccounts')}
          </h2>
          {savingAccounts.length > 0 && (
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
        <div className="bg-white dark:bg-zinc-800 rounded-lg border shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('general.tableAccountNo')}</TableHead>
                <TableHead>{t('general.tableSavingAccount')}</TableHead>
                <TableHead>
                  {showClosedSavingAccounts
                    ? t('general.tableClosedDate')
                    : t('general.tableLastActive')}
                </TableHead>
                {!showClosedSavingAccounts && (
                  <TableHead>{t('general.tableBalance')}</TableHead>
                )}
                <TableHead>{t('general.tableActions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {savingAccounts
                .filter(
                  s => isClosedAccount(s.status) === showClosedSavingAccounts
                )
                .map(acc => (
                  <TableRow
                    key={acc.id}
                    onClick={e => {
                      e.preventDefault()
                      navigate(
                        `/groups/${id}/savings-accounts/${acc.id}/transactions`
                      )
                    }}
                    className="cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700"
                  >
                    <TableCell className="flex items-center gap-2">
                      {statusDot(acc)}
                      <span>{acc.accountNo}</span>
                    </TableCell>
                    <TableCell>{acc.productName}</TableCell>
                    <TableCell>
                      {formatDate(
                        showClosedSavingAccounts
                          ? acc.timeline?.closedOnDate
                          : acc.lastActiveTransactionDate
                      )}
                    </TableCell>
                    {!showClosedSavingAccounts && (
                      <TableCell>
                        {money(acc.accountBalance, acc.currency)}
                      </TableCell>
                    )}
                    <TableCell
                      onClick={e => e.stopPropagation()}
                      className="space-x-2"
                    >
                      {acc.status?.active && (
                        <>
                          <Button
                            size="icon"
                            className="bg-[#1074b9] hover:bg-[#0662a3]"
                          >
                            <ArrowUp className="w-4 h-4 text-white" />
                          </Button>
                          <Button
                            size="icon"
                            className="bg-[#1074b9] hover:bg-[#0662a3]"
                          >
                            <ArrowDown className="w-4 h-4 text-white" />
                          </Button>
                        </>
                      )}
                      {acc.status?.submittedAndPendingApproval && (
                        <Button
                          size="icon"
                          className="bg-[#1074b9] hover:bg-[#0662a3]"
                        >
                          <Check className="w-4 h-4 text-white" />
                        </Button>
                      )}
                      {!acc.status?.submittedAndPendingApproval &&
                        !acc.status?.active && (
                          <>
                            <Button
                              size="icon"
                              className="bg-[#1074b9] hover:bg-[#0662a3]"
                            >
                              <Undo2 className="w-4 h-4 text-white" />
                            </Button>
                            <Button
                              size="icon"
                              className="bg-[#1074b9] hover:bg-[#0662a3]"
                            >
                              <CheckCircle className="w-4 h-4 text-white" />
                            </Button>
                          </>
                        )}
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  )
}

export default GroupsGeneralTab
