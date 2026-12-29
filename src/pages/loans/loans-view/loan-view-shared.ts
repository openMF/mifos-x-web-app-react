/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useOutletContext, useParams } from 'react-router-dom'

/** An option as Fineract sends it ({ id, code, value } or { id, name }) */
export type LoanOption = {
  id?: number
  code?: string
  value?: string
  name?: string
}

/** A loan charge as GET /loans/{id}?associations=charges returns it */
export type LoanCharge = {
  id: number
  chargeId?: number
  name?: string
  penalty?: boolean
  chargeTimeType?: LoanOption
  chargeCalculationType?: LoanOption
  dueDate?: number[]
  submittedOnDate?: number[]
  amount?: number
  amountOrPercentage?: number
  percentage?: number
  amountPaid?: number
  amountWaived?: number
  amountOutstanding?: number
  paid?: boolean
  waived?: boolean
  chargePayable?: boolean
  currency?: { code?: string; displaySymbol?: string }
}

/**
 * The parts of the loan (GET /loans/{id}?associations=all) that the tabs and
 * the actions menu read. The generated type leaves most of these out.
 */
export type LoanDetails = {
  id?: number
  accountNo?: string
  clientId?: number
  clientName?: string
  group?: { id?: number; name?: string }
  status?: {
    id?: number
    code?: string
    value?: string
    description?: string
    pendingApproval?: boolean
    waitingForDisbursal?: boolean
    active?: boolean
    closed?: boolean
    closedObligationsMet?: boolean
    closedWrittenOff?: boolean
    closedRescheduled?: boolean
    overpaid?: boolean
  }
  subStatus?: LoanOption
  currency?: { code?: string; displaySymbol?: string; decimalPlaces?: number }
  loanOfficerName?: string
  loanType?: LoanOption
  principal?: number
  termFrequency?: number
  termPeriodFrequencyType?: LoanOption
  numberOfRepayments?: number
  repaymentEvery?: number
  repaymentFrequencyType?: LoanOption
  interestRatePerPeriod?: number
  externalId?: string
  timeline?: {
    submittedOnDate?: number[]
    expectedDisbursementDate?: number[]
    actualMaturityDate?: number[]
  }
  totalOverpaid?: number
  inArrears?: boolean
  summary?: { inArrears?: boolean }
  chargedOff?: boolean
  canDisburse?: boolean
  multiDisburseLoan?: boolean
  isVariableInstallmentsAllowed?: boolean
  isLoanProductLinkedToFloatingRate?: boolean
  enableIncomeCapitalization?: boolean
  enableBuyDownFee?: boolean
  maxOutstandingLoanBalance?: number
  allowFullTermForTranche?: boolean
  charges?: LoanCharge[]
  overdueCharges?: LoanCharge[]
  originalSchedule?: unknown
  interestRatesPeriods?: {
    fromDate?: number[]
    effectiveInterestRate?: number
  }[]
  disbursementDetails?: {
    id?: number
    principal?: number
    expectedDisbursementDate?: number[]
    actualDisbursementDate?: number[]
    netDisbursalAmount?: number
  }[]
  emiAmountVariations?: {
    termVariationApplicableFrom?: number[]
    termValue?: number
  }[]
}

/** What LoansView passes to its tabs through the Outlet */
export type LoanViewContext = {
  loan?: LoanDetails
  canDetachOriginator?: boolean
  /** Whether the user may pause and resume the delinquency classification */
  canCreateDelinquencyAction?: boolean
  /** Loads the loan again, after a tab changed it */
  reload?: () => void
}

export const useLoanView = () =>
  useOutletContext<LoanViewContext | undefined>() ?? {}

/**
 * Path to go back to after an action: the loan view tab when the action was
 * opened from it, or the client page, since a client's loan has no account
 * view route yet (MXWAR-199).
 */
export const useLoanViewPath = () => {
  const { clientId, groupId, loanId } = useParams()
  return (tab = 'general') =>
    groupId
      ? `/groups/${groupId}/loans-accounts/${loanId}/${tab}`
      : clientId
        ? `/clients/${clientId}/general`
        : '/'
}

/**
 * 1234.5 → "1,234.50", or "—" when there is no amount. `decimals` is the
 * currency's number of decimal places, 2 when not given.
 */
export const formatAmount = (value?: number | null, decimals = 2) =>
  value == null || Number.isNaN(Number(value))
    ? '—'
    : new Intl.NumberFormat(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(Number(value))
