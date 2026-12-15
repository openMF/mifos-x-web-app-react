/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { isAxiosError } from 'axios'

export type ProductOption = { id?: number; name?: string }

/**
 * A product mix: a loan product and the loan products a client may not hold at
 * the same time (restricted). This is the real shape of
 * GET /loanproducts?associations=productMixes and of
 * GET /loanproducts/{productId}/productmix, which the API client types as text.
 * Without a mix, Fineract still answers, but leaves out the productId.
 */
export type ProductMix = {
  productId?: number
  productName?: string
  restrictedProducts?: ProductOption[]
  allowedProducts?: ProductOption[]
}

type ApiErrorResponse = {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

/** The message Fineract sent with a refused request, if there is one */
export const apiErrorMessage = (err: unknown): string | undefined => {
  if (!isAxiosError<ApiErrorResponse>(err)) return undefined
  const data = err.response?.data
  return (
    data?.errors?.[0]?.defaultUserMessage ||
    data?.defaultUserMessage ||
    undefined
  )
}

/** Fineract lists the product itself as allowed, but it cannot be restricted */
export const otherAllowedProducts = (mix: ProductMix, productId: number) =>
  (mix.allowedProducts ?? []).filter(p => p.id !== productId)
