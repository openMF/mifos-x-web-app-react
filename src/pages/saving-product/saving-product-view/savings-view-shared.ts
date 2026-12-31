/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useOutletContext } from 'react-router-dom'

import type { SavingsAccountData } from '@/fineract-api'

/** A Fineract date: [year, month, day] */
export type FineractDate = number[]

/** An option as Fineract sends it ({ id, code, value }) */
export type SavingsOption = { id?: number; code?: string; value?: string }

export type SavingsCurrency = {
  code?: string
  displaySymbol?: string
  decimalPlaces?: number
}

/** A charge on the account, as GET /savingsaccounts/{id}?associations=all returns it */
export type SavingsCharge = {
  id: number
  name?: string
  penalty?: boolean
  isActive?: boolean
  chargeTimeType?: SavingsOption
  chargeCalculationType?: SavingsOption
  dueDate?: FineractDate
  feeOnMonthDay?: number[]
  amount?: number
  amountOrPercentage?: number
  amountPaid?: number
  amountWaived?: number
  amountOutstanding?: number
  currency?: SavingsCurrency
}

export type SavingsTransaction = {
  id: number
  date?: FineractDate
  amount?: number
  runningBalance?: number
  reversed?: boolean
  transactionType?: SavingsOption & {
    deposit?: boolean
    withdrawal?: boolean
    interestPosting?: boolean
    feeDeduction?: boolean
    overdraftInterest?: boolean
    withholdTax?: boolean
  }
}

/**
 * The fields of a savings account that the tabs read. The generated
 * SavingsAccountData types dates as strings and leaves out the summary
 * totals, so the tabs use this shape instead.
 */
export type SavingsAccount = Omit<
  SavingsAccountData,
  'charges' | 'summary' | 'currency' | 'status' | 'timeline' | 'transactions'
> & {
  status?: SavingsOption & { active?: boolean }
  currency?: SavingsCurrency
  nominalAnnualInterestRate?: number
  savingsProductName?: string
  charges?: SavingsCharge[]
  transactions?: SavingsTransaction[]
  timeline?: { activatedOnDate?: FineractDate }
  summary?: {
    accountBalance?: number
    availableBalance?: number
    totalDeposits?: number
    totalWithdrawals?: number
    totalInterestEarned?: number
  }
}

/**
 * An amount in a currency, with the currency's symbol and decimal places
 * (two when the currency doesn't say).
 */
export const formatMoney = (
  value: number | null | undefined,
  currency?: SavingsCurrency
) => {
  if (value == null || Number.isNaN(Number(value))) return '—'
  const digits = currency?.decimalPlaces ?? 2
  const amount = new Intl.NumberFormat(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number(value))
  return `${currency?.displaySymbol ?? ''}${amount}`
}

export type SavingsViewContext = {
  account?: SavingsAccountData
  /**
   * Loads the account again, after a tab changed it. Resolves to false when
   * it could not be loaded; the view then says so and offers a retry.
   */
  reload?: () => Promise<boolean>
  /** A tab changed the account: its data is out of date until it reloads */
  markOutOfDate?: () => void
  outOfDate?: boolean
  /**
   * Marks a charge's action as sent, until endCharge. False when one is
   * already on its way. Kept in the view, so it outlasts the tab.
   */
  beginCharge?: (chargeId?: number) => boolean
  endCharge?: (chargeId?: number) => void
  isChargeBusy?: (chargeId?: number) => boolean
  /** The last load of the account failed */
  loadFailed?: boolean
  /**
   * Whether requests still go to the server and tenant the account was
   * loaded from; a tab checks it before it changes the account
   */
  isSameTarget?: () => boolean
}

/** The account the savings account view loaded, for its tabs */
export const useSavingsView = () => {
  const context = useOutletContext<SavingsViewContext | undefined>()
  return {
    account: context?.account as SavingsAccount | undefined,
    reload: context?.reload,
    markOutOfDate: context?.markOutOfDate,
    outOfDate: Boolean(context?.outOfDate),
    beginCharge: context?.beginCharge,
    endCharge: context?.endCharge,
    isChargeBusy: context?.isChargeBusy,
    loadFailed: Boolean(context?.loadFailed),
    isSameTarget: context?.isSameTarget,
  }
}
