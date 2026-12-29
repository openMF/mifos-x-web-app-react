/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import fineract from '@/lib/axios'

/**
 * Typed calls to Fineract's working capital loan product API
 * (`/v1/working-capital-loan-products`). The generated client in
 * `src/fineract-api` is built from a spec without these endpoints, so the
 * types below are written by hand from Fineract's WorkingCapitalLoanProductData
 * and checked against what a Fineract server returns.
 */

/** An option whose id is the enum name, e.g. { id: 'EIR', code: 'EIR', value: 'Effective Interest Rate' } */
export type StringEnumOption = { id: string; code: string; value: string }

export type GlAccount = { id?: number; name?: string; glCode?: string }

export type WorkingCapitalCurrency = {
  code: string
  name?: string
  decimalPlaces?: number
  inMultiplesOf?: number
  displaySymbol?: string
  displayLabel?: string
}

export type WorkingCapitalBreach = {
  id: number
  name: string
  breachFrequency?: number
  breachFrequencyType?: StringEnumOption
  breachAmountCalculationType?: StringEnumOption
  breachAmount?: number
}

export type WorkingCapitalNearBreach = {
  id: number
  name: string
  frequency?: number
  frequencyType?: StringEnumOption
  /** Percentage of the breach amount */
  threshold?: number
}

export type WorkingCapitalDelinquencyBucket = { id: number; name?: string }

export type WorkingCapitalPaymentAllocation = {
  /** e.g. DEFAULT, REPAYMENT */
  transactionType: string
  paymentAllocationOrder: { paymentAllocationRule: string; order: number }[]
}

/** The terms a loan account may change from the product's values */
export type WorkingCapitalAttributeOverrides = {
  delinquencyBucketClassification?: boolean
  breach?: boolean
  discountDefault?: boolean
  periodPaymentFrequency?: boolean
  periodPaymentFrequencyType?: boolean
}

/** One working capital product as GET /working-capital-loan-products and /{id} return it */
export type WorkingCapitalProduct = {
  id: number
  name: string
  shortName?: string
  description?: string
  fundId?: number
  fundName?: string
  /** yyyy-MM-dd */
  startDate?: string
  /** yyyy-MM-dd */
  closeDate?: string
  externalId?: string
  /** `loanProduct.active` while the product is active */
  status?: string
  currency?: WorkingCapitalCurrency
  amortizationType?: StringEnumOption
  delinquencyBucket?: WorkingCapitalDelinquencyBucket
  breach?: WorkingCapitalBreach
  nearBreach?: WorkingCapitalNearBreach
  npvDayCount?: number
  paymentAllocation?: WorkingCapitalPaymentAllocation[]
  minPrincipal?: number
  principal?: number
  maxPrincipal?: number
  minPeriodPaymentRate?: number
  periodPaymentRate?: number
  maxPeriodPaymentRate?: number
  minAnnualEir?: number
  annualEir?: number
  maxAnnualEir?: number
  minPaymentAmount?: number
  paymentAmount?: number
  maxPaymentAmount?: number
  discount?: number
  repaymentEvery?: number
  repaymentFrequencyType?: StringEnumOption
  /** TPV, ANNUAL_EIR or PAYMENT_AMOUNT */
  paymentAmountCalculationStrategy?: StringEnumOption
  /**
   * A loan product setting Fineract does not send for working capital
   * products; the Angular summary still lists it (as No) under a bucket.
   */
  enableInstallmentLevelDelinquency?: boolean
  delinquencyGraceDays?: number
  delinquencyStartType?: StringEnumOption
  breachGraceDays?: number
  breachStartType?: StringEnumOption
  allowAttributeOverrides?: WorkingCapitalAttributeOverrides
  /** NONE or ACC_DEF_REV_AM */
  accountingRule?: StringEnumOption
  accountingMappings?: Record<string, GlAccount | undefined>
  paymentChannelToFundSourceMappings?: Record<string, unknown>[]
  feeToIncomeAccountMappings?: Record<string, unknown>[]
  penaltyToIncomeAccountMappings?: Record<string, unknown>[]
  chargeOffReasonToExpenseAccountMappings?: Record<string, unknown>[]
  writeOffReasonsToExpenseMappings?: Record<string, unknown>[]
}

const PATH = 'v1/working-capital-loan-products'

export const listWorkingCapitalProducts = async (signal?: AbortSignal) =>
  (await fineract.get<WorkingCapitalProduct[]>(PATH, { signal })).data ?? []

export const getWorkingCapitalProduct = async (
  id: number,
  signal?: AbortSignal
) =>
  (await fineract.get<WorkingCapitalProduct>(`${PATH}/${id}`, { signal })).data

// ---- Create, edit and clone (MXWAR-431) ----

export type TemplateOption = { id: number | string; name: string }

export type TemplateAccount = { id: number; name: string; glCode?: string }

export type WorkingCapitalDelinquencyBucketOption = { id: number; name: string }

/** GET /working-capital-loan-products/template */
export type WorkingCapitalProductTemplate = {
  fundOptions?: TemplateOption[]
  paymentTypeOptions?: TemplateOption[]
  currencyOptions?: {
    code: string
    name: string
    decimalPlaces?: number
    displaySymbol?: string
    displayLabel?: string
  }[]
  amortizationTypeOptions?: StringEnumOption[]
  paymentAmountCalculationStrategyOptions?: StringEnumOption[]
  periodFrequencyTypeOptions?: StringEnumOption[]
  advancedPaymentAllocationTypes?: StringEnumOption[]
  advancedPaymentAllocationTransactionTypes?: StringEnumOption[]
  delinquencyStartTypeOptions?: StringEnumOption[]
  breachStartTypeOptions?: StringEnumOption[]
  delinquencyBucketOptions?: WorkingCapitalDelinquencyBucketOption[]
  breachOptions?: { id: number; name: string }[]
  nearBreachOptions?: { id: number; name: string }[]
  accountingRuleOptions?: StringEnumOption[]
  chargeOffReasonOptions?: TemplateOption[]
  writeOffReasonOptions?: TemplateOption[]
  accountingMappingOptions?: {
    assetAccountOptions?: TemplateAccount[]
    liabilityAccountOptions?: TemplateAccount[]
    incomeAccountOptions?: TemplateAccount[]
    expenseAccountOptions?: TemplateAccount[]
    assetAndLiabilityAccountOptions?: TemplateAccount[]
  }
}

export const getWorkingCapitalTemplate = async (signal?: AbortSignal) =>
  (
    await fineract.get<WorkingCapitalProductTemplate>(`${PATH}/template`, {
      signal,
    })
  ).data

/** The product with the template, the way Angular loads it to edit or clone */
export const getWorkingCapitalProductWithTemplate = async (
  id: number,
  signal?: AbortSignal
) => {
  const { data } = await fineract.get<
    WorkingCapitalProduct & WorkingCapitalProductTemplate
  >(`${PATH}/${id}`, { params: { template: true }, signal })
  return data
}

export const createWorkingCapitalProduct = async (
  payload: Record<string, unknown>
) => (await fineract.post<{ resourceId?: number }>(PATH, payload)).data

export const updateWorkingCapitalProduct = async (
  id: number,
  payload: Record<string, unknown>
) =>
  (await fineract.put<{ resourceId?: number }>(`${PATH}/${id}`, payload)).data
