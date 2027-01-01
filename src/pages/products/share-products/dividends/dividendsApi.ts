/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import fineract from '@/lib/axios'

/**
 * Typed calls to Fineract's share dividend API. The generated client has them
 * too, but types every request and response as a string.
 */

export type Dividend = {
  id: number
  amount?: number
  /** `...initiated` until it is approved; a scheduler job then pays it out */
  status?: { id?: number; code?: string; value?: string }
  dividendPeriodStartDate?: number[]
  dividendPeriodEndDate?: number[]
}

export type DividendProduct = {
  id: number
  name?: string
  currency?: {
    code?: string
    decimalPlaces?: number
    inMultiplesOf?: number
  }
}

export type DividendPayload = {
  dividendPeriodStartDate: string
  dividendPeriodEndDate: string
  /** Sent as text, since a JS number can't hold Fineract's DECIMAL(19,6) */
  dividendAmount: string
}

const path = (productId: number) => `v1/shareproduct/${productId}/dividend`

export const getDividendProduct = async (
  productId: number,
  signal?: AbortSignal
) =>
  (
    await fineract.get<DividendProduct>(`v1/products/share/${productId}`, {
      signal,
    })
  ).data

/** One page of a product's dividends, the newest first */
export const listDividends = async (
  productId: number,
  page: number,
  pageSize: number,
  signal?: AbortSignal
) => {
  const { data } = await fineract.get<{
    totalFilteredRecords?: number
    pageItems?: Dividend[]
  }>(path(productId), {
    signal,
    // Without a limit newer Fineract versions send the first 10 only
    params: {
      offset: (page - 1) * pageSize,
      limit: pageSize,
      orderBy: 'id',
      sortOrder: 'DESC',
    },
  })
  return {
    total: data?.totalFilteredRecords ?? 0,
    dividends: data?.pageItems ?? [],
  }
}

/** Resolves to false when maker-checker only queued it for approval */
export const createDividend = async (
  productId: number,
  payload: DividendPayload
): Promise<boolean> => {
  const { data } = await fineract.post<{ rollbackTransaction?: boolean }>(
    path(productId),
    { ...payload, dateFormat: 'yyyy-MM-dd', locale: 'en' }
  )
  return !data?.rollbackTransaction
}

/**
 * Whether Fineract refused a dividend because nobody held shares in the
 * period, which its own text doesn't say clearly.
 */
export const hasNoEligibleShares = (error: unknown): boolean => {
  const errors = (
    error as {
      response?: {
        data?: { errors?: { userMessageGlobalisationCode?: string }[] }
      }
    }
  )?.response?.data?.errors
  return (errors ?? []).some(
    ({ userMessageGlobalisationCode: code }) =>
      code === 'error.msg.shareproduct.shareaccounts.not.defined' ||
      code === 'error.msg.divident.processing.eligible.shares.not.found'
  )
}
