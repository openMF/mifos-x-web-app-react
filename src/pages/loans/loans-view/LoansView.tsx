/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useState } from 'react'
import { Outlet, useParams } from 'react-router-dom'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useAccountBreadcrumbs } from '@/components/custom/breadcrumbs/accountBreadcrumbs'
import { useSetCopilotEntity } from '@/hooks/use-copilot-context'
import Dropdown from '@/components/custom/navbar/Dropdown'
import RouteSuccessMessage from '@/components/custom/route-success-message/RouteSuccessMessage'
import AppTabs from '@/components/custom/tabs/AppTabs'
import { useEntityDatatables } from '@/components/datatables/useEntityDatatables'

import type {
  GetLoansLoanIdResponse,
  GetLoansLoanIdStatus,
} from '@/fineract-api'
import { LoansApi } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { LOAN_ACTION_PERMISSIONS } from '@/lib/route-permissions'
import { usePermissions } from '@/hooks/use-permissions'

import { faCircle, faMoneyBill } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Menu } from 'lucide-react'

const loansApi = new LoansApi(getConfiguration())

/** Extension for properties the API may return but are not on the generated type. */
type ExtendedLoan = GetLoansLoanIdResponse & {
  group?: { name?: string }
  subStatus?: { code?: string }
  isVariableInstallmentsAllowed?: boolean
  multiDisburseLoan?: boolean
  originalSchedule?: unknown
  overdueCharges?: unknown[]
  isLoanProductLinkedToFloatingRate?: boolean
  enableBuyDownFee?: boolean
  inArrears?: boolean
  loanStatus?: GetLoansLoanIdStatus
  loanStatusType?: { value?: string }
}

/* loan stages helper */
type LoanStage =
  | 'CREATED'
  | 'APPROVED'
  | 'ACTIVE'
  | 'OVERPAID'
  | 'WRITTEN_OFF'
  | 'CLOSED'
const getLoanStage = (ln: ExtendedLoan): LoanStage => {
  const s = ln.status ?? ({} as GetLoansLoanIdStatus)
  if (s.pendingApproval) return 'CREATED'
  if (
    (!s.active && s.waitingForDisbursal) ||
    (s.description ?? '').toLowerCase() === 'approved'
  ) {
    return 'APPROVED'
  }
  if (s.active) return 'ACTIVE'
  if (s.overpaid) return 'OVERPAID'
  if (s.closedWrittenOff) return 'WRITTEN_OFF'
  return 'CLOSED'
}

/**
 * Contract Termination can be posted: Fineract only accepts it on a loan with
 * a progressive schedule, and once per loan (the sub-status records it).
 */
const canTerminateContract = (ln: ExtendedLoan) =>
  ln.loanScheduleType?.code === 'PROGRESSIVE' &&
  ln.subStatus?.code !== 'loanSubStatus.loanSubStatusType.contractTermination'

/* build dropdown menu based on loan stage + perms */
interface MenuItem {
  label: string
  path?: string
  disabled?: boolean
  children?: MenuItem[]
}

type LoanAction = keyof typeof LOAN_ACTION_PERMISSIONS

function buildLoanMenu(
  loan: ExtendedLoan,
  can: (permission?: string) => boolean,
  groupId?: string,
  loanId?: string
) {
  const stage = getLoanStage(loan)
  const items: MenuItem[] = []

  // Each item opens actions/<action>, which needs the permission the route
  // guard checks for that page; the user only sees the ones they may use.
  const allow = (label: string, action: LoanAction): MenuItem | null =>
    can(LOAN_ACTION_PERMISSIONS[action])
      ? { label, path: `loans-accounts/${loanId}/actions/${action}` }
      : null
  const add = (label: string, action: LoanAction) => {
    const item = allow(label, action)
    if (item) items.push(item)
  }
  const compact = <T,>(a: Array<T | null | undefined>) =>
    a.filter(Boolean) as T[]

  switch (stage) {
    case 'CREATED': {
      add('Add Loan Charge', 'AddLoanCharge')
      add('Approve', 'Approve')
      add('Modify Application', 'Modify')
      add('Reject', 'Reject')
      add('Attach Loan Originator', 'AttachLoanOriginator')

      const more = compact([
        allow('Withdrawn by Client', 'WithdrawnByClient'),
        allow('Delete', 'Delete'),
        allow('Add Collateral', 'AddCollateral'),
        allow('View Guarantors', 'ViewGuarantors'),
        allow('Create Guarantor', 'CreateGuarantor'),
        allow('Loan Screen Reports', 'LoanScreenReports'),
        allow('Assign Loan Officer', 'AssignLoanOfficer'),
        loan.isVariableInstallmentsAllowed
          ? allow('Edit Repayment Schedule', 'EditRepaymentSchedule')
          : null,
      ])
      if (more.length) items.push({ label: 'More', children: more })
      break
    }

    case 'APPROVED': {
      add('Disburse', 'Disburse')
      add('Disburse to Savings', 'DisbursetoSavings')
      add('Undo Approval', 'UndoApproval')
      add('Assign Loan Officer', 'AssignLoanOfficer')

      const more = compact([
        allow('Add Loan Charge', 'AddLoanCharge'),
        allow('View Guarantors', 'ViewGuarantors'),
        allow('Create Guarantor', 'CreateGuarantor'),
        allow('Loan Screen Report', 'LoanScreenReports'),
      ])
      if (more.length) items.push({ label: 'More', children: more })
      break
    }

    case 'ACTIVE': {
      add('Add Loan Charge', 'AddLoanCharge')
      add('Foreclosure', 'Foreclosure')
      add('Make Repayment', 'MakeRepayment')
      add('Undo Disbursal', 'UndoDisbursal')
      add('Add Interest Pause', 'AddInterestPause')
      add('Assign Loan Officer', 'AssignLoanOfficer')
      add('Prepay Loan', 'PrepayLoan')
      add('Charge-Off', 'Charge-Off')
      add('Re-Age', 'Re-Age')
      add('Re-Amortize', 'Re-Amortize')

      const payments = compact([
        allow('Goodwill Credit', 'GoodwillCredit'),
        allow('Interest Payment Waiver', 'InterestPaymentWaiver'),
        allow('Payout Refund', 'PayoutRefund'),
        allow('Merchant Issued Refund', 'MerchantIssuedRefund'),
      ])
      if (payments.length) items.push({ label: 'Payments', children: payments })

      const more = compact([
        allow('Waive Interest', 'WaiveInterest'),
        allow('Reschedule', 'Reschedule'),
        allow('Write Off', 'WriteOff'),
        allow('Close (as Rescheduled)', 'Close-as-Rescheduled'),
        allow('Close', 'Close'),
        allow('Loan Screen Report', 'LoanScreenReports'),
        allow('View Guarantors', 'ViewGuarantors'),
        allow('Create Guarantor', 'CreateGuarantor'),
        allow('Recover From Guarantor', 'RecoverFromGuarantor'),
        allow('Sell Loan', 'SellLoan'),
        canTerminateContract(loan)
          ? allow('Contract Termination', 'ContractTermination')
          : null,
      ])
      if (more.length) items.push({ label: 'More', children: more })
      break
    }

    case 'OVERPAID': {
      add('Add Loan Charge', 'AddLoanCharge')
      add('Credit Balance Refund', 'CreditBalanceRefund')
      add('Make Repayment', 'MakeRepayment')
      break
    }

    case 'WRITTEN_OFF': {
      add('Recovery Payment', 'RecoveryPayment')
      add('Undo Write-off', 'UndoWriteOff')
      break
    }

    case 'CLOSED':
    default: {
      const payments = compact([
        allow('Goodwill Credit', 'GoodwillCredit'),
        allow('Interest Payment Waiver', 'InterestPaymentWaiver'),
        allow('Payout Refund', 'PayoutRefund'),
        allow('Merchant Issued Refund', 'MerchantIssuedRefund'),
      ])
      if (payments.length) items.push({ label: 'Payments', children: payments })
      break
    }
  }

  if (!items.length) items.push({ label: 'No actions', disabled: true })

  const prefix = groupId ? `groups/${groupId}/` : ''
  return items.map(it =>
    it.children
      ? {
          ...it,
          children: it.children.map(c => ({
            ...c,
            path: `${prefix}${c.path}`,
          })),
        }
      : it.path
        ? { ...it, path: `${prefix}${it.path}` }
        : it
  )
}

const LoansView = () => {
  const { groupId, loanId } = useParams()
  const { can } = usePermissions()
  const [loan, setLoan] = useState<ExtendedLoan>()
  const [reloadKey, setReloadKey] = useState(0)
  const reload = useCallback(() => setReloadKey(k => k + 1), [])

  // fetch loan data, with the associations the tabs read (charges, original
  // schedule, tranches...), like the Angular web app
  useEffect(() => {
    setLoan(undefined)
    if (!loanId) return
    let cancelled = false
    ;(async () => {
      try {
        const res = await loansApi.retrieveLoan(
          Number(loanId),
          undefined,
          'all',
          'guarantors,futureSchedule'
        )
        if (!cancelled) setLoan(res.data as ExtendedLoan)
      } catch (err) {
        if (!cancelled) console.error('Failed to fetch loan', err)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [loanId, reloadKey])

  useSetCopilotEntity(
    loan && (!loanId || loan.id == null || loan.id === Number(loanId))
      ? {
          clientName: loan.clientName ?? loan.group?.name ?? null,
          clientId: loan.clientId ?? null,
          loanId: loan.id ?? (loanId ? Number(loanId) : null),
        }
      : null
  )

  // status handling
  const s = loan?.status ?? loan?.loanStatus ?? ({} as GetLoansLoanIdStatus)
  const statusDesc = (
    s.description ??
    loan?.loanStatusType?.value ??
    ''
  ).toLowerCase()

  const inArrears = Boolean(loan?.inArrears ?? loan?.summary?.inArrears)
  const isActive = Boolean(s.active || statusDesc === 'active')
  const isApproved = Boolean(
    (!s.active && s.waitingForDisbursal) || statusDesc === 'approved'
  )
  const isPending = Boolean(s.pendingApproval || statusDesc.includes('pending'))

  const statusColor = inArrears
    ? 'text-yellow-400'
    : isActive
      ? 'text-green-400'
      : isApproved
        ? 'text-blue-500'
        : isPending
          ? 'text-orange-400'
          : 'text-zinc-400'

  // key info
  const productName = loan?.loanProductName ?? '—'
  const accountNo = loan?.accountNo ?? '—'
  const borrowerName = loan?.group?.name ?? loan?.clientName ?? '—'
  const breadcrumbs = useAccountBreadcrumbs({
    ownerLabel: loan?.group?.name ?? loan?.clientName,
    accountLabel: loan?.accountNo,
  })

  const datatables = useEntityDatatables('m_loan')

  // build actions + tabs
  const actions = loan ? buildLoanMenu(loan, can, groupId, loanId) : []
  const base = `groups/${groupId}/loans-accounts/${loanId}`
  // tabs that only apply to some loans show for those loans, as in the Angular web app
  const tab = (show: unknown, label: string, path: string) =>
    show ? [{ label, href: `${base}/${path}` }] : []
  const tabs = [
    { label: 'General', href: `${base}/general` },
    { label: 'Dashboard', href: `${base}/dashboard` },
    { label: 'Account Details', href: `${base}/accountdetail` },
    ...tab(loan?.originalSchedule, 'Original Schedule', 'original-schedule'),
    { label: 'Repayment Schedule', href: `${base}/repayment-schedule` },
    { label: 'Transactions', href: `${base}/transactions` },
    ...tab(
      loan?.enableIncomeCapitalization,
      'Deferred Income',
      'deferred-income'
    ),
    ...tab(loan?.enableBuyDownFee, 'Buy Down Fees', 'buy-down-fees'),
    { label: 'Loan Collateral Details', href: `${base}/loan-collateral` },
    { label: 'Guarantors', href: `${base}/guarantors` },
    ...tab(
      loan?.multiDisburseLoan,
      'Loan Tranche Details',
      'loan-tranche-details'
    ),
    { label: 'Term Variations', href: `${base}/term-variations` },
    ...tab(loan?.overdueCharges?.length, 'Overdue Charges', 'overdue-charges'),
    ...tab(
      loan?.isLoanProductLinkedToFloatingRate,
      'Floating Interest Rates',
      'floating-interest-rates'
    ),
    ...tab(loan?.charges?.length, 'Charges', 'charges'),
    { label: 'Loan Documents', href: `${base}/loan-documents` },
    { label: 'Notes', href: `${base}/notes` },
    ...tab(loan?.clientId, 'Standing Instructions', 'standing-instructions'),
    { label: 'Originators', href: `${base}/originators` },
    ...datatables.map(datatable => ({
      label: datatable.label,
      href: `${base}/datatables/${encodeURIComponent(datatable.name)}`,
    })),
  ]

  return (
    <div className="px-6 py-8 max-w-7xl mx-auto">
      {/* breadcrumbs */}
      <AppBreadCrumbs items={breadcrumbs} />

      <RouteSuccessMessage className="mt-6" />

      {/* loan header card */}
      <div className="bg-[#0e77b7] text-white p-6 mt-6 rounded-t-lg flex justify-between items-start relative">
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
            <span>Loan Account</span>
          </div>
          <div>Product: {productName}</div>
          <div>Account No: {accountNo}</div>
          <div>Borrower: {borrowerName}</div>
        </div>

        {/* actions dropdown */}
        <div className="flex flex-col h-full">
          <div className="flex justify-end">
            <Dropdown
              name={
                <span className="flex items-center gap-2">
                  <Menu />
                </span>
              }
              options={
                actions.length
                  ? actions
                  : [{ label: 'No actions', disabled: true }]
              }
            />
          </div>
        </div>
      </div>

      {/* tabs + outlet */}
      <AppTabs tabs={tabs} />
      <div className="bg-white dark:bg-zinc-800 rounded-b-lg border p-6 border-zinc-200 dark:border-zinc-700 shadow-sm">
        <Outlet
          context={{
            loan,
            canDetachOriginator: can('DETACH_LOAN_ORIGINATOR'),
            reload,
          }}
        />
      </div>
    </div>
  )
}

export default LoansView
