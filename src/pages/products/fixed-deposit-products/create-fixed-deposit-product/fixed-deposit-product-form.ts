/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type productsEn from '@/locales/en-US/products.json'

// The OpenAPI spec types GET /fixeddepositproducts/template as a plain string
// and leaves several create fields out, so the shapes used here are local.

/** Translation keys for the form's field labels */
export type FieldLabelKey =
  keyof (typeof productsEn)['createFixedDepositProduct']['fields']

export type EnumOption = { id: number; code?: string; value?: string }

export type GlAccountOption = { id: number; name?: string; glCode?: string }

/** A charge as the template lists it, and as GET /fixeddepositproducts/{id} returns the attached ones */
export type ChargeOption = {
  id: number
  name?: string
  amount?: number
  currency?: { code?: string }
  chargeTimeType?: { value?: string }
  chargeCalculationType?: { value?: string }
}

export type FixedDepositProductTemplate = {
  currency?: { code?: string; decimalPlaces?: number }
  currencyOptions?: { code: string; name?: string; decimalPlaces?: number }[]
  interestCompoundingPeriodType?: EnumOption
  interestPostingPeriodType?: EnumOption
  interestCalculationType?: EnumOption
  interestCalculationDaysInYearType?: EnumOption
  interestCompoundingPeriodTypeOptions?: EnumOption[]
  interestPostingPeriodTypeOptions?: EnumOption[]
  interestCalculationTypeOptions?: EnumOption[]
  interestCalculationDaysInYearTypeOptions?: EnumOption[]
  lockinPeriodFrequencyTypeOptions?: EnumOption[]
  periodFrequencyTypeOptions?: EnumOption[]
  preClosurePenalInterestOnTypeOptions?: EnumOption[]
  taxGroupOptions?: { id: number; name?: string }[]
  chargeOptions?: ChargeOption[]
  accountingMappingOptions?: {
    assetAccountOptions?: GlAccountOption[]
    liabilityAccountOptions?: GlAccountOption[]
    expenseAccountOptions?: GlAccountOption[]
    incomeAccountOptions?: GlAccountOption[]
  }
  chartTemplate?: { periodTypes?: EnumOption[] }
}

export type ChartSlabForm = {
  /** Set for a slab the product already has, so an update keeps it */
  id?: number
  periodType?: number
  fromPeriod?: number
  toPeriod?: number
  amountRangeFrom?: number
  amountRangeTo?: number
  annualInterestRate?: number
  description?: string
}

export type ChartForm = {
  /** Set when editing a product, so the update changes the existing chart */
  id?: number
  name: string
  description: string
  fromDate: string
  endDate: string
  isPrimaryGroupingByAmount: boolean
  chartSlabs: ChartSlabForm[]
}

/** GL account fields sent when accounting is cash or accrual based */
export const ACCOUNT_MAPPING_FIELDS = {
  assets: [
    'savingsReferenceAccountId',
    'feesReceivableAccountId',
    'penaltiesReceivableAccountId',
  ],
  liabilities: [
    'savingsControlAccountId',
    'transfersInSuspenseAccountId',
    'interestPayableAccountId',
  ],
  expenses: ['interestOnSavingsAccountId'],
  income: ['incomeFromFeeAccountId', 'incomeFromPenaltyAccountId'],
} as const

/** Only needed for accrual accounting */
export const ACCRUAL_ONLY_FIELDS: readonly AccountMappingField[] = [
  'feesReceivableAccountId',
  'penaltiesReceivableAccountId',
  'interestPayableAccountId',
]

export type AccountMappingField =
  (typeof ACCOUNT_MAPPING_FIELDS)[keyof typeof ACCOUNT_MAPPING_FIELDS][number]

export const ACCOUNTING_RULE_NONE = 1
export const ACCOUNTING_RULE_CASH = 2
export const ACCOUNTING_RULE_ACCRUAL_PERIODIC = 3

export type FixedDepositProductForm = {
  name: string
  shortName: string
  description: string
  currencyCode: string
  digitsAfterDecimal?: number
  inMultiplesOf?: number
  minDepositAmount?: number
  depositAmount?: number
  maxDepositAmount?: number
  interestCompoundingPeriodType?: number
  interestPostingPeriodType?: number
  interestCalculationType?: number
  interestCalculationDaysInYearType?: number
  lockinPeriodFrequency?: number
  lockinPeriodFrequencyType?: number
  minDepositTerm?: number
  minDepositTermTypeId?: number
  inMultiplesOfDepositTerm?: number
  inMultiplesOfDepositTermTypeId?: number
  maxDepositTerm?: number
  maxDepositTermTypeId?: number
  preClosurePenalApplicable: boolean
  preClosurePenalInterest?: number
  preClosurePenalInterestOnTypeId?: number
  withHoldTax: boolean
  taxGroupId?: number
  chart: ChartForm
  chargeIds: number[]
  accountingRule: number
  accounts: Partial<Record<AccountMappingField, number>>
}

export type FixedDepositStepProps = {
  formData: FixedDepositProductForm
  onChange: (data: FixedDepositProductForm) => void
  template?: FixedDepositProductTemplate
}

const today = () => {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export const createInitialForm = (): FixedDepositProductForm => ({
  name: '',
  shortName: '',
  description: '',
  currencyCode: '',
  preClosurePenalApplicable: false,
  withHoldTax: false,
  chart: {
    name: '',
    description: '',
    fromDate: today(),
    endDate: '',
    isPrimaryGroupingByAmount: false,
    chartSlabs: [],
  },
  chargeIds: [],
  accountingRule: ACCOUNTING_RULE_NONE,
  accounts: {},
})

/** Fills the defaults the template suggests, without overwriting user input */
export const applyTemplateDefaults = (
  form: FixedDepositProductForm,
  template: FixedDepositProductTemplate
): FixedDepositProductForm => {
  const currency = template.currency ?? template.currencyOptions?.[0]
  return {
    ...form,
    currencyCode: form.currencyCode || currency?.code || '',
    digitsAfterDecimal: form.digitsAfterDecimal ?? currency?.decimalPlaces,
    interestCompoundingPeriodType:
      form.interestCompoundingPeriodType ??
      template.interestCompoundingPeriodType?.id,
    interestPostingPeriodType:
      form.interestPostingPeriodType ?? template.interestPostingPeriodType?.id,
    interestCalculationType:
      form.interestCalculationType ?? template.interestCalculationType?.id,
    interestCalculationDaysInYearType:
      form.interestCalculationDaysInYearType ??
      template.interestCalculationDaysInYearType?.id,
  }
}

export const toSelectOptions = (options: EnumOption[] | undefined) =>
  (options ?? []).map(option => ({
    id: option.id.toString(),
    name: option.value ?? option.id.toString(),
  }))

// The select cannot be cleared, so optional selects get a "None" option
const NONE_OPTION_ID = 'none'

export const withNoneOption = (
  options: { id: string; name: string }[],
  noneLabel: string
) => [{ id: NONE_OPTION_ID, name: noneLabel }, ...options]

/** Turns a select's value into an id, with "None" leaving the field unset */
export const fromSelectValue = (value: string) =>
  value === NONE_OPTION_ID ? undefined : Number(value)

/** Turns an input's text into a number, keeping an empty input unset */
export const toOptionalNumber = (value: string) =>
  value === '' ? undefined : Number(value)

const isBlank = (value: unknown) =>
  value === undefined || value === null || value === ''

/** Drops unset fields, since Fineract rejects some of them when sent blank */
const withoutBlanks = <T extends Record<string, unknown>>(value: T) =>
  Object.fromEntries(
    Object.entries(value).filter(([, field]) => !isBlank(field))
  ) as Partial<T>

// Matches the locale the other product forms send numbers and dates in
const LOCALE = 'en'

export const buildFixedDepositProductRequest = (
  form: FixedDepositProductForm
) => {
  const { chart, chargeIds, accounts, ...fields } = form
  const usesAccounts = form.accountingRule !== ACCOUNTING_RULE_NONE
  const isAccrual = form.accountingRule === ACCOUNTING_RULE_ACCRUAL_PERIODIC

  const accountFields = usesAccounts
    ? Object.fromEntries(
        Object.entries(accounts).filter(
          ([field]) =>
            isAccrual ||
            !ACCRUAL_ONLY_FIELDS.includes(field as AccountMappingField)
        )
      )
    : {}

  return {
    ...withoutBlanks({
      ...fields,
      // Validation checks the trimmed values, so the trimmed values are sent
      name: form.name.trim(),
      shortName: form.shortName.trim(),
      description: form.description.trim(),
      preClosurePenalInterest: form.preClosurePenalApplicable
        ? form.preClosurePenalInterest
        : undefined,
      preClosurePenalInterestOnTypeId: form.preClosurePenalApplicable
        ? form.preClosurePenalInterestOnTypeId
        : undefined,
      taxGroupId: form.withHoldTax ? form.taxGroupId : undefined,
    }),
    ...accountFields,
    charges: chargeIds.map(id => ({ id })),
    charts: [
      {
        ...withoutBlanks({
          id: chart.id,
          name: chart.name.trim(),
          description: chart.description.trim(),
          fromDate: chart.fromDate,
          endDate: chart.endDate,
        }),
        isPrimaryGroupingByAmount: chart.isPrimaryGroupingByAmount,
        dateFormat: 'yyyy-MM-dd',
        locale: LOCALE,
        chartSlabs: chart.chartSlabs.map(slab => ({
          ...withoutBlanks(slab),
          incentives: [],
        })),
      },
    ],
    locale: LOCALE,
  }
}

type IdOf = { id?: number }

type ChartResponse = {
  id?: number
  name?: string
  description?: string
  fromDate?: number[] | string
  endDate?: number[] | string
  isPrimaryGroupingByAmount?: boolean
  chartSlabs?: (Omit<ChartSlabForm, 'periodType'> & { periodType?: IdOf })[]
}

/**
 * GET /fixeddepositproducts/{id}. The spec leaves out most of these fields, so
 * the shape is local.
 */
export type FixedDepositProductResponse = {
  name?: string
  shortName?: string
  description?: string
  currency?: { code?: string; decimalPlaces?: number; inMultiplesOf?: number }
  minDepositAmount?: number
  depositAmount?: number
  maxDepositAmount?: number
  interestCompoundingPeriodType?: IdOf
  interestPostingPeriodType?: IdOf
  interestCalculationType?: IdOf
  interestCalculationDaysInYearType?: IdOf
  lockinPeriodFrequency?: number
  lockinPeriodFrequencyType?: IdOf
  minDepositTerm?: number
  minDepositTermType?: IdOf
  inMultiplesOfDepositTerm?: number
  inMultiplesOfDepositTermType?: IdOf
  maxDepositTerm?: number
  maxDepositTermType?: IdOf
  preClosurePenalApplicable?: boolean
  preClosurePenalInterest?: number
  preClosurePenalInterestOnType?: IdOf
  withHoldTax?: boolean
  taxGroup?: IdOf
  activeChart?: ChartResponse
  interestRateCharts?: ChartResponse[]
  charges?: ChargeOption[]
  accountingRule?: IdOf
  accountingMappings?: Record<string, IdOf | undefined>
}

/** GET names some GL accounts differently from the request fields */
const MAPPING_RESPONSE_NAMES: Partial<Record<AccountMappingField, string>> = {
  feesReceivableAccountId: 'feeReceivableAccount',
  penaltiesReceivableAccountId: 'penaltyReceivableAccount',
}

/** Fineract returns dates as [year, month, day] unless a format is given */
const toDateInput = (date?: number[] | string) => {
  if (!Array.isArray(date)) return date ?? ''
  const [year, month, day] = date
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * The form values of an existing product, for the edit page. The form holds
 * one interest rate chart, so it takes the active chart; the product's other
 * charts are left out of the update and keep their values.
 */
export const toFixedDepositProductForm = (
  product: FixedDepositProductResponse
): FixedDepositProductForm => {
  const chart = product.activeChart ?? product.interestRateCharts?.[0]
  const accountFields = Object.values(ACCOUNT_MAPPING_FIELDS).flat()
  const accounts = Object.fromEntries(
    accountFields
      .map(field => {
        const name = MAPPING_RESPONSE_NAMES[field] ?? field.replace(/Id$/, '')
        return [field, product.accountingMappings?.[name]?.id] as const
      })
      .filter(([, id]) => id !== undefined)
  ) as FixedDepositProductForm['accounts']

  return {
    name: product.name ?? '',
    shortName: product.shortName ?? '',
    description: product.description ?? '',
    currencyCode: product.currency?.code ?? '',
    digitsAfterDecimal: product.currency?.decimalPlaces,
    // Fineract stores 0 for a product without a currency multiple; the form leaves it empty
    inMultiplesOf: product.currency?.inMultiplesOf || undefined,
    minDepositAmount: product.minDepositAmount,
    depositAmount: product.depositAmount,
    maxDepositAmount: product.maxDepositAmount,
    interestCompoundingPeriodType: product.interestCompoundingPeriodType?.id,
    interestPostingPeriodType: product.interestPostingPeriodType?.id,
    interestCalculationType: product.interestCalculationType?.id,
    interestCalculationDaysInYearType:
      product.interestCalculationDaysInYearType?.id,
    lockinPeriodFrequency: product.lockinPeriodFrequency,
    lockinPeriodFrequencyType: product.lockinPeriodFrequencyType?.id,
    minDepositTerm: product.minDepositTerm,
    minDepositTermTypeId: product.minDepositTermType?.id,
    inMultiplesOfDepositTerm: product.inMultiplesOfDepositTerm,
    inMultiplesOfDepositTermTypeId: product.inMultiplesOfDepositTermType?.id,
    maxDepositTerm: product.maxDepositTerm,
    maxDepositTermTypeId: product.maxDepositTermType?.id,
    preClosurePenalApplicable: product.preClosurePenalApplicable ?? false,
    preClosurePenalInterest: product.preClosurePenalInterest,
    preClosurePenalInterestOnTypeId: product.preClosurePenalInterestOnType?.id,
    withHoldTax: product.withHoldTax ?? false,
    taxGroupId: product.taxGroup?.id,
    chart: {
      id: chart?.id,
      name: chart?.name ?? '',
      description: chart?.description ?? '',
      fromDate: toDateInput(chart?.fromDate),
      endDate: toDateInput(chart?.endDate),
      isPrimaryGroupingByAmount: chart?.isPrimaryGroupingByAmount ?? false,
      chartSlabs: (chart?.chartSlabs ?? []).map(slab => ({
        id: slab.id,
        periodType: slab.periodType?.id,
        fromPeriod: slab.fromPeriod,
        toPeriod: slab.toPeriod,
        amountRangeFrom: slab.amountRangeFrom,
        amountRangeTo: slab.amountRangeTo,
        annualInterestRate: slab.annualInterestRate,
        description: slab.description,
      })),
    },
    chargeIds: (product.charges ?? [])
      .map(charge => charge.id)
      .filter((id): id is number => id !== undefined),
    accountingRule: product.accountingRule?.id ?? ACCOUNTING_RULE_NONE,
    accounts,
  }
}

/**
 * The body of PUT /fixeddepositproducts/{id}. Slabs keep their ids, so
 * Fineract updates them; a slab the user removed has to be sent as
 * { id, delete: true }, since a slab left out of the list is kept.
 * New slabs go last: Fineract looks up each slab with an id among the chart's
 * slabs, and fails with a 500 if a slab added earlier in the request (which
 * has no id yet) is among them.
 *
 * Charges are sent only when the user changed them: Fineract replaces the
 * product's charges with the list it gets, but its GET leaves out inactive
 * charges, so sending the loaded list would detach them.
 */
export const buildFixedDepositProductUpdateRequest = (
  form: FixedDepositProductForm,
  originalSlabIds: number[],
  originalChargeIds: number[]
) => {
  const { charges, ...request } = buildFixedDepositProductRequest(form)
  const keptIds = new Set(form.chart.chartSlabs.map(slab => slab.id))
  const removedSlabs = originalSlabIds
    .filter(id => !keptIds.has(id))
    .map(id => ({ id, delete: true }))
  const [chart] = request.charts
  // Fineract keeps a chart or slab field that the request leaves out, so on an
  // existing chart or slab a field the user cleared is sent as null
  const existingSlabs = chart.chartSlabs
    .filter(slab => slab.id !== undefined)
    .map(slab => ({
      ...slab,
      fromPeriod: slab.fromPeriod ?? null,
      toPeriod: slab.toPeriod ?? null,
      amountRangeFrom: slab.amountRangeFrom ?? null,
      amountRangeTo: slab.amountRangeTo ?? null,
      description: slab.description ?? null,
    }))
  const newSlabs = chart.chartSlabs.filter(slab => slab.id === undefined)
  const clearedChartFields =
    chart.id === undefined
      ? {}
      : {
          description: chart.description ?? null,
          endDate: chart.endDate ?? null,
        }
  const chargesChanged =
    form.chargeIds.length !== originalChargeIds.length ||
    form.chargeIds.some(id => !originalChargeIds.includes(id))
  return {
    ...request,
    // Fineract only updates the multiple when the request includes it, so a
    // cleared multiple is sent as 0, which it stores as "no multiple"
    inMultiplesOf: form.inMultiplesOf ?? 0,
    // Fineract keeps a field the request leaves out, so optional settings the
    // user cleared are sent as null, which clears them. The minimum and
    // maximum deposit amounts can't be cleared this way: Fineract rejects null
    lockinPeriodFrequency: form.lockinPeriodFrequency ?? null,
    maxDepositTerm: form.maxDepositTerm ?? null,
    inMultiplesOfDepositTerm: form.inMultiplesOfDepositTerm ?? null,
    ...(chargesChanged && { charges }),
    charts: [
      {
        ...chart,
        ...clearedChartFields,
        chartSlabs: [...existingSlabs, ...removedSlabs, ...newSlabs],
      },
    ],
  }
}

/**
 * The template with the product's attached charges added to its charge options. The template
 * lists fee charges only, so without this a penalty attached to the product would be missing
 * from the Charges step: still sent on save, but not shown and not removable.
 */
export const withAttachedCharges = (
  template: FixedDepositProductTemplate,
  attached: ChargeOption[] = []
): FixedDepositProductTemplate => {
  const options = template.chargeOptions ?? []
  const missing = attached.filter(
    charge => !options.some(option => option.id === charge.id)
  )
  return missing.length
    ? { ...template, chargeOptions: [...options, ...missing] }
    : template
}
