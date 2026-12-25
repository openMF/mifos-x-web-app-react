/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { isClosedAccount } from '@/lib/account-status'

export interface AccountCurrencyInfo {
  code?: string
  decimalPlaces?: number
}

export interface AccountStatusLike {
  active?: boolean
  approved?: boolean
  closed?: boolean
  code?: string
  value?: string
  description?: string
  pendingApproval?: boolean
  submittedAndPendingApproval?: boolean
}

export interface EntityStatusLike {
  id?: number
  code?: string
  value?: string
  description?: string
}

/**
 * Formats an amount in its account's currency (e.g. `$1,000.00`), falling back
 * to plain localized digits when the currency code is absent or unrecognized.
 */
export const formatMoney = (
  value: unknown,
  currency?: AccountCurrencyInfo,
  locale = 'en-US'
): string => {
  if (typeof value !== 'number') return '—'
  const digits = currency?.decimalPlaces ?? 2
  const options = {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }
  try {
    return new Intl.NumberFormat(locale, {
      ...options,
      style: 'currency',
      currency: currency?.code,
    }).format(value)
  } catch {
    return new Intl.NumberFormat(locale, options).format(value)
  }
}

/** Tailwind background class for a loan, savings, or share account status dot. */
export const accountStatusDotClass = (
  status?: AccountStatusLike,
  inArrears = false
): string => {
  if (inArrears) return 'bg-red-500'
  if (status?.active) return 'bg-green-500'
  if (status?.submittedAndPendingApproval || status?.pendingApproval) {
    return 'bg-yellow-500'
  }
  if (isClosedAccount(status)) return 'bg-zinc-400'
  if (status?.approved) return 'bg-sky-500'

  const val = String(status?.value ?? status?.description ?? '').toLowerCase()
  if (val === 'active') return 'bg-green-500'
  if (val.includes('pending')) return 'bg-yellow-500'
  if (val === 'approved') return 'bg-sky-500'
  if (
    val.includes('closed') ||
    val.includes('rejected') ||
    val.includes('withdrawn')
  ) {
    return 'bg-zinc-400'
  }
  return val ? 'bg-sky-500' : 'bg-zinc-400'
}

/** Tailwind background class for a group or center status indicator dot. */
export const groupStatusDotClass = (status?: EntityStatusLike): string => {
  const code = status?.code?.toLowerCase()
  const label = String(status?.value ?? status?.description ?? '').toLowerCase()

  if (
    code === 'groupingstatustype.active' ||
    label === 'active' ||
    status?.id === 300
  ) {
    return 'bg-green-500'
  }
  if (
    code === 'groupingstatustype.pending' ||
    label === 'pending' ||
    status?.id === 100
  ) {
    return 'bg-yellow-500'
  }
  if (code === 'groupingstatustype.inactive' || label === 'inactive') {
    return 'bg-orange-500'
  }
  return 'bg-zinc-400'
}
