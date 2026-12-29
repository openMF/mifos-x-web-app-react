/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

// The generated client does not describe the body of
// GET /products/share/template, so the parts this form reads are typed here.
export interface EnumOption {
  id?: number
  code?: string
  value?: string
}

export interface CurrencyOption {
  code?: string
  name?: string
  decimalPlaces?: number
  inMultiplesOf?: number
  displayLabel?: string
}

export interface GlAccountOption {
  id?: number
  name?: string
  glCode?: string
}

export interface ChargeOption {
  id?: number
  name?: string
  amount?: number
  currency?: CurrencyOption
  chargeTimeType?: EnumOption
  chargeCalculationType?: EnumOption
}

export interface ShareProductTemplate {
  currencyOptions?: CurrencyOption[]
  chargeOptions?: ChargeOption[]
  minimumActivePeriodFrequencyTypeOptions?: EnumOption[]
  lockinPeriodFrequencyTypeOptions?: EnumOption[]
  accountingMappingOptions?: {
    assetAccountOptions?: GlAccountOption[]
    liabilityAccountOptions?: GlAccountOption[]
    equityAccountOptions?: GlAccountOption[]
    incomeAccountOptions?: GlAccountOption[]
  }
}

// Share products only support no accounting or cash based accounting
export const ACCOUNTING_RULE = {
  none: 1,
  cash: 2,
} as const

export type GlAccountType = 'asset' | 'liability' | 'equity' | 'income'

export type GlMappingKey =
  | 'shareReferenceId'
  | 'shareSuspenseId'
  | 'shareEquityId'
  | 'incomeFromFeeAccountId'

// GL accounts Fineract asks for under cash based accounting
export const CASH_GL_MAPPINGS: { key: GlMappingKey; type: GlAccountType }[] = [
  { key: 'shareReferenceId', type: 'asset' },
  { key: 'shareSuspenseId', type: 'liability' },
  { key: 'shareEquityId', type: 'equity' },
  { key: 'incomeFromFeeAccountId', type: 'income' },
]

export const getRequiredGlMappings = (accountingRule?: number) =>
  accountingRule === ACCOUNTING_RULE.cash ? CASH_GL_MAPPINGS : []

export interface MarketPricePeriodForm {
  /** Set for a period the product already has, so Fineract updates it */
  id?: number
  fromDate: string
  shareValue: number
}

export interface ShareProductForm {
  // Details
  name: string
  shortName: string
  description: string
  // Currency
  currencyCode?: string
  digitsAfterDecimal?: number
  inMultiplesOf?: number
  // Terms
  totalShares?: number
  sharesIssued?: number
  unitPrice?: number
  // Settings
  minimumShares?: number
  nominalShares?: number
  maximumShares?: number
  minimumActivePeriodForDividends?: number
  minimumactiveperiodFrequencyType?: number
  lockinPeriodFrequency?: number
  lockinPeriodFrequencyType?: number
  allowDividendCalculationForInactiveClients: boolean
  // Market price
  marketPricePeriods: MarketPricePeriodForm[]
  // Charges
  chargeIds: number[]
  // Accounting
  accountingRule: number
  glMappings: Partial<Record<GlMappingKey, number>>
}

export const initialShareProductForm: ShareProductForm = {
  name: '',
  shortName: '',
  description: '',
  allowDividendCalculationForInactiveClients: false,
  marketPricePeriods: [],
  chargeIds: [],
  accountingRule: ACCOUNTING_RULE.none,
  glMappings: {},
}

export type FormUpdater = (patch: Partial<ShareProductForm>) => void

/** Empty input means "not set" rather than zero */
export const toOptionalNumber = (value: string) =>
  value === '' ? undefined : Number(value)

export const toSelectOptions = (options?: EnumOption[]) =>
  (options ?? [])
    .filter(option => option.id !== undefined)
    .map(option => ({ id: option.id!.toString(), name: option.value ?? '' }))

/** Shares issued multiplied by the unit price, as Fineract stores it */
export const getShareCapital = (form: ShareProductForm) =>
  form.sharesIssued !== undefined && form.unitPrice !== undefined
    ? form.sharesIssued * form.unitPrice
    : undefined

/** Builds the POST /products/share body from the form state */
export const buildShareProductPayload = (form: ShareProductForm) => {
  const glMappings = Object.fromEntries(
    getRequiredGlMappings(form.accountingRule).map(({ key }) => [
      key,
      form.glMappings[key],
    ])
  )

  return {
    locale: 'en',
    name: form.name.trim(),
    shortName: form.shortName.trim(),
    description: form.description.trim(),
    currencyCode: form.currencyCode,
    digitsAfterDecimal: form.digitsAfterDecimal,
    inMultiplesOf: form.inMultiplesOf,
    totalShares: form.totalShares,
    sharesIssued: form.sharesIssued,
    unitPrice: form.unitPrice,
    shareCapital: getShareCapital(form),
    minimumShares: form.minimumShares,
    nominalShares: form.nominalShares,
    maximumShares: form.maximumShares,
    minimumActivePeriodForDividends: form.minimumActivePeriodForDividends,
    minimumactiveperiodFrequencyType: form.minimumactiveperiodFrequencyType,
    lockinPeriodFrequency: form.lockinPeriodFrequency,
    lockinPeriodFrequencyType: form.lockinPeriodFrequencyType,
    allowDividendCalculationForInactiveClients:
      form.allowDividendCalculationForInactiveClients,
    marketPricePeriods: form.marketPricePeriods.map(period => ({
      ...period,
      dateFormat: 'yyyy-MM-dd',
      locale: 'en',
    })),
    chargesSelected: form.chargeIds.map(id => ({ id })),
    accountingRule: form.accountingRule,
    ...glMappings,
  }
}

// GET /products/share/{id}. Several fields have different names than in the
// request, enums come back as objects and dates as [year, month, day]
export interface ShareProductResponse {
  id?: number
  name?: string
  shortName?: string
  description?: string
  currency?: CurrencyOption
  totalShares?: number
  totalSharesIssued?: number
  unitPrice?: number
  minimumShares?: number
  nominalShares?: number
  maximumShares?: number
  marketPrice?: { id?: number; fromDate?: number[]; shareValue?: number }[]
  charges?: ChargeOption[]
  allowDividendCalculationForInactiveClients?: boolean
  lockinPeriod?: number
  lockPeriodTypeEnum?: EnumOption
  minimumActivePeriod?: number
  minimumActivePeriodForDividendsTypeEnum?: EnumOption
  accountingRule?: EnumOption
  accountingMappings?: Partial<Record<GlMappingKey, GlAccountOption>>
}

const pad = (value: number) => value.toString().padStart(2, '0')

/** [2027, 1, 5] -> "2027-01-05" */
export const toDateInput = (date?: number[]) =>
  date && date.length === 3 ? `${date[0]}-${pad(date[1])}-${pad(date[2])}` : ''

/** Fineract stores a cleared period type as "Invalid" (id 4) */
const INVALID_PERIOD_TYPE = 4

const toPeriodType = (period?: number, type?: EnumOption) =>
  period === undefined || period === null || type?.id === INVALID_PERIOD_TYPE
    ? undefined
    : type?.id

const orUndefined = (value?: number | null) =>
  value === null ? undefined : value

/** Maps a saved share product to the form the create steps edit */
export const toShareProductForm = (
  product: ShareProductResponse
): ShareProductForm => {
  const accountingRule = product.accountingRule?.id ?? ACCOUNTING_RULE.none
  const glMappings = Object.fromEntries(
    getRequiredGlMappings(accountingRule)
      .map(({ key }) => [key, product.accountingMappings?.[key]?.id])
      .filter(([, id]) => id !== undefined)
  ) as Partial<Record<GlMappingKey, number>>

  return {
    name: product.name ?? '',
    shortName: product.shortName ?? '',
    description: product.description ?? '',
    currencyCode: product.currency?.code,
    digitsAfterDecimal: product.currency?.decimalPlaces,
    // A stored 0 means "not set", and the step only accepts 1 or more
    inMultiplesOf: product.currency?.inMultiplesOf || undefined,
    totalShares: orUndefined(product.totalShares),
    sharesIssued: orUndefined(product.totalSharesIssued),
    unitPrice: orUndefined(product.unitPrice),
    // Fineract accepts a 0 minimum on create but rejects it on update, so a
    // stored 0 is read as "not set" and left out of the update
    minimumShares: product.minimumShares || undefined,
    nominalShares: orUndefined(product.nominalShares),
    maximumShares: orUndefined(product.maximumShares),
    minimumActivePeriodForDividends: orUndefined(product.minimumActivePeriod),
    minimumactiveperiodFrequencyType: toPeriodType(
      product.minimumActivePeriod,
      product.minimumActivePeriodForDividendsTypeEnum
    ),
    lockinPeriodFrequency: orUndefined(product.lockinPeriod),
    lockinPeriodFrequencyType: toPeriodType(
      product.lockinPeriod,
      product.lockPeriodTypeEnum
    ),
    allowDividendCalculationForInactiveClients:
      product.allowDividendCalculationForInactiveClients ?? false,
    marketPricePeriods: (product.marketPrice ?? [])
      .map(period => ({
        id: period.id,
        fromDate: toDateInput(period.fromDate),
        shareValue: period.shareValue ?? 0,
      }))
      .sort((a, b) => a.fromDate.localeCompare(b.fromDate)),
    chargeIds: (product.charges ?? [])
      .map(charge => charge.id)
      .filter((id): id is number => id !== undefined),
    accountingRule,
    glMappings,
  }
}

/**
 * Builds the PUT /products/share/{id} body. Fineract only changes the fields
 * that are sent, so a cleared lock-in or minimum active period is sent as
 * null; its period type is left out, because a null type is stored as
 * "Invalid". Market prices are sent with their ids, and Fineract deletes the
 * ones that are left out.
 *
 * Charges are sent only if the user changed them: Fineract leaves deactivated
 * charges out of the product it returns but keeps them attached, so sending
 * the list unchanged would detach them.
 */
export const buildShareProductUpdatePayload = (
  form: ShareProductForm,
  saved: ShareProductForm
) => {
  const chargesChanged =
    form.chargeIds.length !== saved.chargeIds.length ||
    form.chargeIds.some(id => !saved.chargeIds.includes(id))
  const {
    chargesSelected,
    lockinPeriodFrequency,
    lockinPeriodFrequencyType,
    minimumActivePeriodForDividends,
    minimumactiveperiodFrequencyType,
    unitPrice,
    ...payload
  } = buildShareProductPayload(form)
  // When the request has a unit price but no shares issued, Fineract works out
  // the share capital from the total shares instead, so with no shares issued
  // an unchanged unit price is left out and the stored capital is kept
  const keepsShareCapital =
    form.sharesIssued === undefined && unitPrice === saved.unitPrice

  return {
    ...payload,
    ...(!keepsShareCapital && { unitPrice }),
    // Fineract changes the currency only if the code, the decimal places and
    // the multiple are all sent; an empty multiple is a stored 0
    inMultiplesOf: payload.inMultiplesOf ?? 0,
    ...(chargesChanged && { chargesSelected }),
    marketPricePeriods: form.marketPricePeriods.map(period => ({
      ...(period.id !== undefined && { id: period.id }),
      fromDate: period.fromDate,
      shareValue: period.shareValue,
      dateFormat: 'yyyy-MM-dd',
      locale: 'en',
    })),
    ...(lockinPeriodFrequency === undefined
      ? { lockinPeriodFrequency: null }
      : { lockinPeriodFrequency, lockinPeriodFrequencyType }),
    ...(minimumActivePeriodForDividends === undefined
      ? { minimumActivePeriodForDividends: null }
      : {
          minimumActivePeriodForDividends,
          minimumactiveperiodFrequencyType,
        }),
  }
}
