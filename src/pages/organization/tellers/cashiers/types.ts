/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { AxiosError } from 'axios'
import type { TFunction } from 'i18next'

/** GET /tellers/{tellerId}/cashiers/{cashierId} and the list's cashiers */
export type Cashier = {
  id?: number
  tellerId?: number
  staffId?: number
  staffName?: string
  description?: string
  /** yyyy-MM-dd */
  startDate?: string
  endDate?: string
  isFullDay?: boolean
  /** "HH:mm", or a blank string for a full day */
  startTime?: string
  endTime?: string
}

/** GET /tellers/{tellerId}/cashiers */
export type CashiersOfTeller = {
  tellerId?: number
  tellerName?: string
  officeName?: string
  cashiers?: Cashier[]
}

/** GET /tellers/{tellerId}/cashiers/template */
export type CashierTemplate = {
  tellerName?: string
  officeName?: string
  staffOptions?: Array<{ id?: number; displayName?: string }>
}

/**
 * The body of POST and PUT /tellers/{tellerId}/cashiers. The generated
 * request types leave out startDate and the time fields (see ISSUES.md).
 */
export type CashierPayload = {
  staffId: number
  description?: string
  startDate: string
  endDate: string
  isFullDay: boolean
  hourStartTime?: string
  minStartTime?: string
  hourEndTime?: string
  minEndTime?: string
  startTime?: string
  endTime?: string
  dateFormat: string
  locale: string
}

type ApiErrorResponse = {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

export const apiErrorMessage = (err: unknown, fallback: string) => {
  const data = (err as AxiosError<ApiErrorResponse>).response?.data
  return (
    data?.errors?.[0]?.defaultUserMessage ||
    data?.defaultUserMessage ||
    fallback
  )
}

/** "09:00 - 17:30", or "Full day" */
export const shiftLabel = (c: Cashier, t: TFunction<'organization'>) =>
  c.isFullDay || !c.startTime?.trim()
    ? t('cashiers.shift.fullDay')
    : t('cashiers.shift.range', {
        start: c.startTime?.trim(),
        end: c.endTime?.trim(),
      })

export type CurrencyOption = {
  code?: string
  name?: string
  displayLabel?: string
  displaySymbol?: string
  decimalPlaces?: number
}

/** GET /tellers/{tellerId}/cashiers/{cashierId}/transactions/template */
export type CashierTxnTemplate = {
  officeName?: string
  tellerId?: number
  tellerName?: string
  cashierId?: number
  cashierName?: string
  startDate?: string | number[]
  endDate?: string | number[]
  currencyOptions?: CurrencyOption[]
}

/** Body of POST .../allocate and POST .../settle */
export type CashierTxnPayload = {
  txnDate: string
  currencyCode: string
  txnAmount: number
  txnNote: string
  dateFormat: string
  locale: string
}

export type CashierTransactionItem = {
  id?: number
  txnDate?: string | number[]
  txnType?: { id?: number; value?: string }
  txnAmount?: number
  txnNote?: string
  entityId?: number
  entityType?: string
}

/** GET /tellers/{tellerId}/cashiers/{cashierId}/summaryandtransactions */
export type CashierTransactionsSummary = {
  officeName?: string
  tellerId?: number
  tellerName?: string
  cashierId?: number
  cashierName?: string
  sumCashAllocation?: number
  sumInwardCash?: number
  sumOutwardCash?: number
  sumCashSettlement?: number
  netCash?: number
  cashierTransactions?: {
    totalFilteredRecords?: number
    pageItems?: CashierTransactionItem[]
  }
}

export const formatCurrencyOptionLabel = (option: CurrencyOption): string =>
  option.displayLabel?.trim() ||
  (option.name && option.code
    ? `${option.name} (${option.code})`
    : (option.code ?? ''))

export const formatCashAmount = (
  amount?: number | null,
  decimalPlaces?: number
): string => {
  if (amount == null || !Number.isFinite(amount)) return '—'
  const digits =
    typeof decimalPlaces === 'number' &&
    Number.isInteger(decimalPlaces) &&
    decimalPlaces >= 0 &&
    decimalPlaces <= 20
      ? decimalPlaces
      : 2
  return amount.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export const isCashierTxnColumn = (
  txnType: CashierTransactionItem['txnType'],
  column: 'allocation' | 'cashIn' | 'cashOut' | 'settlement'
): boolean => {
  const value = txnType?.value?.trim().toLowerCase()
  const id = txnType?.id
  switch (column) {
    case 'allocation':
      return value === 'allocate cash' || id === 101
    case 'settlement':
      return value === 'settle cash' || id === 102
    case 'cashIn':
      return value === 'cash in' || id === 103
    case 'cashOut':
      return value === 'cash out' || id === 104
  }
}
