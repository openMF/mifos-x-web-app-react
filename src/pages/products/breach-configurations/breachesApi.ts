/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import fineract from '@/lib/axios'
import type {
  StringEnumOption,
  WorkingCapitalBreach,
} from '../loan-products/working-capital/workingCapitalProductsApi'

/**
 * Typed calls to Fineract's working capital breach API
 * (`/v1/working-capital/breach`), which the generated client in
 * `src/fineract-api` doesn't have.
 */

/** The amount is decimal text: a JS number can't hold Fineract's DECIMAL(19,6) */
export type Breach = Omit<WorkingCapitalBreach, 'breachAmount'> & {
  breachAmount?: string
}

/** GET /working-capital/breach/template */
export type BreachTemplate = {
  breachFrequencyTypeOptions?: StringEnumOption[]
  breachAmountCalculationTypeOptions?: StringEnumOption[]
}

/** Fineract refuses any other key, so there is no locale here */
export type BreachPayload = {
  name: string
  breachFrequency: number
  breachFrequencyType: string
  breachAmountCalculationType: string
  /** Sent as text, which Fineract reads exactly */
  breachAmount: string
}

const PATH = 'v1/working-capital/breach'

/** "12.500000" as "12.5" */
const trimZeros = (amount: string) =>
  amount.includes('.') ? amount.replace(/\.?0+$/, '') : amount

/**
 * Reads a response with each breachAmount kept as text, since JSON.parse would
 * round a long one. A breach name can't be mistaken for the key: quotes inside
 * a JSON string are escaped.
 */
export const parseBreaches = (body: unknown): unknown => {
  if (typeof body !== 'string') return body
  const exact = body.replace(
    /"breachAmount"(\s*:\s*)(-?\d+(?:\.\d+)?)(?![\d.eE])/g,
    (_match, colon: string, amount: string) =>
      `"breachAmount"${colon}"${trimZeros(amount)}"`
  )
  try {
    return JSON.parse(exact)
  } catch {
    // Not JSON, such as a proxy's error page: left as it came, as axios does
    return body
  }
}

export const getBreachTemplate = async (signal?: AbortSignal) =>
  (await fineract.get<BreachTemplate>(`${PATH}/template`, { signal })).data

export const listBreaches = async (signal?: AbortSignal) =>
  (
    await fineract.get<Breach[]>(`${PATH}/breaches`, {
      signal,
      transformResponse: parseBreaches,
    })
  ).data ?? []

export const getBreach = async (id: number, signal?: AbortSignal) =>
  (
    await fineract.get<Breach>(`${PATH}/breaches/${id}`, {
      signal,
      transformResponse: parseBreaches,
    })
  ).data

export const createBreach = async (payload: BreachPayload) =>
  (await fineract.post<{ resourceId?: number }>(`${PATH}/breaches`, payload))
    .data

export const updateBreach = async (id: number, payload: BreachPayload) =>
  (
    await fineract.put<{ resourceId?: number }>(
      `${PATH}/breaches/${id}`,
      payload
    )
  ).data

export const deleteBreach = async (id: number) => {
  await fineract.delete(`${PATH}/breaches/${id}`)
}

/**
 * Why Fineract refused a save or delete, when its own text ("Data integrity
 * issue with resource: 4") wouldn't tell the user: the name is taken, or a
 * working capital product still uses the breach.
 */
export const breachConflict = (
  error: unknown
): 'duplicated' | 'linked' | null => {
  const data = (
    error as {
      response?: {
        data?: {
          userMessageGlobalisationCode?: string
          errors?: { userMessageGlobalisationCode?: string }[]
        }
      }
    }
  )?.response?.data
  const codes = [
    data?.userMessageGlobalisationCode,
    ...(data?.errors ?? []).map(e => e.userMessageGlobalisationCode),
  ]
  if (codes.some(code => code?.endsWith('.entity.duplicated')))
    return 'duplicated'
  if (codes.some(code => code?.endsWith('.entity.linked'))) return 'linked'
  return null
}
