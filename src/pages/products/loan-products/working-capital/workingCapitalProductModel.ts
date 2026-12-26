/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type {
  WorkingCapitalProduct,
  WorkingCapitalProductTemplate,
} from './workingCapitalProductsApi'

/**
 * The form of a working capital product, as the Angular web app's create and
 * edit stepper holds it. Numbers are kept as the text typed, so an empty box
 * stays empty; the request is built from them by `buildPayload`.
 */

export type PaymentStrategy = 'TPV' | 'ANNUAL_EIR' | 'PAYMENT_AMOUNT'

export const DEFAULT_STRATEGY: PaymentStrategy = 'TPV'

/** Fineract's own names, used when the template sends no strategy options */
export const FALLBACK_STRATEGIES: { id: PaymentStrategy; value: string }[] = [
  { id: 'TPV', value: 'Total Payment Volume' },
  { id: 'ANNUAL_EIR', value: 'Annual EIR' },
  { id: 'PAYMENT_AMOUNT', value: 'Payment Amount' },
]

/** The terms a loan account may change; the master toggle sets all five */
export const OVERRIDE_KEYS = [
  'delinquencyBucketClassification',
  'discountDefault',
  'periodPaymentFrequency',
  'periodPaymentFrequencyType',
  'breach',
] as const
export type OverrideKey = (typeof OVERRIDE_KEYS)[number]

export type AccountingRule = 'NONE' | 'ACC_DEF_REV_AM'

export type AccountList =
  | 'assetOrLiability'
  | 'asset'
  | 'income'
  | 'expense'
  | 'liability'

export type AccountField = {
  /** Request field, e.g. fundSourceAccountId */
  key: string
  /** Name Fineract returns it under in accountingMappings */
  read: string
  list: AccountList
  required: boolean
}

/** The accounts of a working capital product, section by section (Angular order) */
export const ACCOUNT_SECTIONS: { section: string; fields: AccountField[] }[] = [
  {
    section: 'assets',
    fields: [
      {
        key: 'fundSourceAccountId',
        read: 'fundSourceAccount',
        list: 'assetOrLiability',
        required: true,
      },
      {
        key: 'loanPortfolioAccountId',
        read: 'loanPortfolioAccount',
        list: 'asset',
        required: true,
      },
      {
        key: 'transfersInSuspenseAccountId',
        read: 'transfersInSuspenseAccount',
        list: 'asset',
        required: true,
      },
      {
        key: 'receivableFeeAccountId',
        read: 'receivableFeeAccount',
        list: 'asset',
        required: true,
      },
      {
        key: 'receivablePenaltyAccountId',
        read: 'receivablePenaltyAccount',
        list: 'asset',
        required: true,
      },
    ],
  },
  {
    section: 'income',
    fields: [
      {
        key: 'incomeFromDiscountFeeAccountId',
        read: 'incomeFromDiscountFeeAccount',
        list: 'income',
        required: true,
      },
      {
        key: 'incomeFromFeeAccountId',
        read: 'incomeFromFeeAccount',
        list: 'income',
        required: true,
      },
      {
        key: 'incomeFromPenaltyAccountId',
        read: 'incomeFromPenaltyAccount',
        list: 'income',
        required: true,
      },
      {
        key: 'incomeFromRecoveryAccountId',
        read: 'incomeFromRecoveryAccount',
        list: 'income',
        required: true,
      },
      {
        key: 'incomeFromChargeOffFeesAccountId',
        read: 'incomeFromChargeOffFeesAccount',
        list: 'income',
        required: false,
      },
      {
        key: 'incomeFromChargeOffPenaltyAccountId',
        read: 'incomeFromChargeOffPenaltyAccount',
        list: 'income',
        required: false,
      },
      {
        key: 'incomeFromGoodwillCreditFeesAccountId',
        read: 'incomeFromGoodwillCreditFeesAccount',
        list: 'income',
        required: false,
      },
      {
        key: 'incomeFromGoodwillCreditPenaltyAccountId',
        read: 'incomeFromGoodwillCreditPenaltyAccount',
        list: 'income',
        required: false,
      },
    ],
  },
  {
    section: 'expenses',
    fields: [
      {
        key: 'writeOffAccountId',
        read: 'writeOffAccount',
        list: 'expense',
        required: true,
      },
      {
        key: 'goodwillCreditAccountId',
        read: 'goodwillCreditAccount',
        list: 'expense',
        required: false,
      },
      {
        key: 'chargeOffExpenseAccountId',
        read: 'chargeOffExpenseAccount',
        list: 'expense',
        required: false,
      },
      {
        key: 'chargeOffFraudExpenseAccountId',
        read: 'chargeOffFraudExpenseAccount',
        list: 'expense',
        required: false,
      },
    ],
  },
  {
    section: 'liabilities',
    fields: [
      {
        key: 'overpaymentLiabilityAccountId',
        read: 'overpaymentLiabilityAccount',
        list: 'liability',
        required: true,
      },
      {
        key: 'deferredIncomeLiabilityAccountId',
        read: 'deferredIncomeLiabilityAccount',
        list: 'liability',
        required: true,
      },
    ],
  },
]

export const ACCOUNT_FIELDS = ACCOUNT_SECTIONS.flatMap(s => s.fields)

/** A row of an advanced accounting table; both ids are kept as text */
export type MappingRow = { value: string; account: string }

export const ADVANCED_TABLES = [
  {
    key: 'paymentChannelToFundSourceMappings',
    valueKey: 'paymentTypeId',
    accountKey: 'fundSourceAccountId',
    readValue: 'paymentType',
    readAccount: 'fundSourceAccount',
    list: 'asset',
  },
  {
    key: 'chargeOffReasonToExpenseAccountMappings',
    valueKey: 'chargeOffReasonCodeValueId',
    accountKey: 'expenseAccountId',
    readValue: 'reasonCodeValue',
    readAccount: 'expenseAccount',
    list: 'expense',
  },
  {
    key: 'writeOffReasonsToExpenseMappings',
    valueKey: 'writeOffReasonCodeValueId',
    accountKey: 'expenseAccountId',
    readValue: 'reasonCodeValue',
    readAccount: 'expenseAccount',
    list: 'expense',
  },
] as const
export type AdvancedTableKey = (typeof ADVANCED_TABLES)[number]['key']

export type AllocationEntry = { transactionType: string; rules: string[] }

export type WorkingCapitalFormState = {
  // Details
  name: string
  shortName: string
  externalId: string
  description: string
  /** yyyy-MM-dd, as a date input holds it */
  startDate: string
  closeDate: string
  fundId: string
  // Currency
  currencyCode: string
  digitsAfterDecimal: string
  inMultiplesOf: string
  // Terms
  minPrincipal: string
  principal: string
  maxPrincipal: string
  strategy: string
  minPeriodPaymentRate: string
  periodPaymentRate: string
  maxPeriodPaymentRate: string
  minAnnualEir: string
  annualEir: string
  maxAnnualEir: string
  minPaymentAmount: string
  paymentAmount: string
  maxPaymentAmount: string
  discount: string
  repaymentEvery: string
  repaymentFrequencyType: string
  // Settings
  amortizationType: string
  npvDayCount: string
  allowAttributeConfiguration: boolean
  allowAttributeOverrides: Record<OverrideKey, boolean>
  delinquencyBucketId: string
  delinquencyGraceDays: string
  delinquencyStartType: string
  breachId: string
  nearBreachId: string
  breachGraceDays: string
  breachStartType: string
  // Payment allocation
  allocations: AllocationEntry[]
  // Accounting
  accountingRule: AccountingRule
  accounts: Record<string, string>
  advancedAccounting: boolean
  advancedTables: Record<AdvancedTableKey, MappingRow[]>
}

const noOverrides = (on: boolean) =>
  Object.fromEntries(OVERRIDE_KEYS.map(key => [key, on])) as Record<
    OverrideKey,
    boolean
  >

export const emptyTables = () =>
  Object.fromEntries(
    ADVANCED_TABLES.map(t => [t.key, []])
  ) as unknown as Record<AdvancedTableKey, MappingRow[]>

/**
 * The template's default allocation: the DEFAULT transaction type with the
 * rules in the order the template lists them.
 */
export const defaultAllocations = (
  template: WorkingCapitalProductTemplate
): AllocationEntry[] => [
  {
    transactionType: 'DEFAULT',
    rules: (template.advancedPaymentAllocationTypes ?? []).map(r => r.code),
  },
]

export const emptyForm = (
  template: WorkingCapitalProductTemplate
): WorkingCapitalFormState => ({
  name: '',
  shortName: '',
  externalId: '',
  description: '',
  startDate: '',
  closeDate: '',
  fundId: '',
  currencyCode: '',
  // Starts blank for a new working capital product, unlike a loan product
  digitsAfterDecimal: '',
  inMultiplesOf: '0',
  minPrincipal: '',
  principal: '',
  maxPrincipal: '',
  strategy: DEFAULT_STRATEGY,
  minPeriodPaymentRate: '',
  periodPaymentRate: '',
  maxPeriodPaymentRate: '',
  minAnnualEir: '',
  annualEir: '',
  maxAnnualEir: '',
  minPaymentAmount: '',
  paymentAmount: '',
  maxPaymentAmount: '',
  discount: '',
  repaymentEvery: '',
  repaymentFrequencyType: '',
  amortizationType: '',
  npvDayCount: '1',
  allowAttributeConfiguration: true,
  allowAttributeOverrides: noOverrides(true),
  delinquencyBucketId: '',
  delinquencyGraceDays: '',
  delinquencyStartType: '',
  breachId: '',
  nearBreachId: '',
  breachGraceDays: '',
  breachStartType: '',
  allocations: defaultAllocations(template),
  accountingRule: 'NONE',
  accounts: {},
  advancedAccounting: false,
  advancedTables: emptyTables(),
})

const text = (value: unknown) =>
  value === undefined || value === null ? '' : String(value)

/** Fineract sends 2026-12-31 as [2026, 12, 31] on some versions, or as text */
const isoDate = (value: unknown): string => {
  if (Array.isArray(value) && value.length >= 3) {
    const [y, m, d] = value as number[]
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  }
  return typeof value === 'string' ? value.slice(0, 10) : ''
}

/** The form of an existing product, for edit and clone */
export const formFromProduct = (
  product: WorkingCapitalProduct,
  template: WorkingCapitalProductTemplate
): WorkingCapitalFormState => {
  const base = emptyForm(template)
  const overrides = product.allowAttributeOverrides
  const allowOverrides = {
    ...noOverrides(false),
    ...Object.fromEntries(
      OVERRIDE_KEYS.map(key => [key, overrides?.[key] === true])
    ),
  } as Record<OverrideKey, boolean>
  const strategy =
    product.paymentAmountCalculationStrategy?.id ?? DEFAULT_STRATEGY
  const mappings = (product.accountingMappings ?? {}) as Record<
    string,
    { id?: number } | undefined
  >
  const accountingRule = (product.accountingRule?.id ??
    'NONE') as AccountingRule
  const accounts: Record<string, string> = {}
  if (accountingRule !== 'NONE') {
    for (const field of ACCOUNT_FIELDS) {
      const id = mappings[field.read]?.id
      if (id !== undefined) accounts[field.key] = String(id)
    }
  }
  const tables = emptyTables()
  const rowsOf = product as unknown as Record<
    string,
    Record<string, { id?: number }>[] | undefined
  >
  for (const table of ADVANCED_TABLES) {
    tables[table.key] = (rowsOf[table.key] ?? []).map(row => ({
      value: text(row[table.readValue]?.id),
      account: text(row[table.readAccount]?.id),
    }))
  }
  const allocations = product.paymentAllocation?.length
    ? product.paymentAllocation.map(entry => ({
        transactionType: entry.transactionType,
        rules: [...entry.paymentAllocationOrder]
          .sort((a, b) => a.order - b.order)
          .map(rule => rule.paymentAllocationRule),
      }))
    : base.allocations
  return {
    ...base,
    name: text(product.name),
    shortName: text(product.shortName),
    externalId: text(product.externalId),
    description: text(product.description),
    startDate: isoDate(product.startDate),
    closeDate: isoDate(product.closeDate),
    fundId: text(product.fundId),
    currencyCode: text(product.currency?.code),
    digitsAfterDecimal: text(product.currency?.decimalPlaces),
    inMultiplesOf: text(product.currency?.inMultiplesOf ?? 0),
    minPrincipal: text(product.minPrincipal),
    principal: text(product.principal),
    maxPrincipal: text(product.maxPrincipal),
    strategy,
    minPeriodPaymentRate: text(product.minPeriodPaymentRate),
    periodPaymentRate: text(product.periodPaymentRate),
    maxPeriodPaymentRate: text(product.maxPeriodPaymentRate),
    minAnnualEir: text(product.minAnnualEir),
    annualEir: text(product.annualEir),
    maxAnnualEir: text(product.maxAnnualEir),
    minPaymentAmount: text(product.minPaymentAmount),
    paymentAmount: text(product.paymentAmount),
    maxPaymentAmount: text(product.maxPaymentAmount),
    discount: text(product.discount),
    repaymentEvery: text(product.repaymentEvery),
    repaymentFrequencyType: text(product.repaymentFrequencyType?.id),
    amortizationType: text(product.amortizationType?.id),
    npvDayCount: text(product.npvDayCount ?? 1),
    allowAttributeConfiguration: Object.values(allowOverrides).some(Boolean),
    allowAttributeOverrides: allowOverrides,
    delinquencyBucketId: text(product.delinquencyBucket?.id),
    delinquencyGraceDays: text(product.delinquencyGraceDays),
    delinquencyStartType: text(product.delinquencyStartType?.code),
    breachId: text(product.breach?.id),
    nearBreachId: text(product.nearBreach?.id),
    breachGraceDays: text(product.breachGraceDays),
    breachStartType: text(product.breachStartType?.code),
    allocations,
    accountingRule,
    accounts,
    advancedAccounting:
      tables.paymentChannelToFundSourceMappings.length > 0 ||
      tables.chargeOffReasonToExpenseAccountMappings.length > 0 ||
      tables.writeOffReasonsToExpenseMappings.length > 0,
    advancedTables: tables,
  }
}

/** A cloned product starts without the identity of the one it copies */
export const clearedForClone = (
  form: WorkingCapitalFormState
): WorkingCapitalFormState => ({
  ...form,
  name: '',
  shortName: '',
  externalId: '',
})

// ---------- Validation (Angular's validators) ----------

/** Fineract takes less than 10^13 (9999999999999.999999 at most) for an annual EIR */
export const MAX_CALCULABLE_ANNUAL_EIR = 10_000_000_000_000
export const SIX_DECIMALS_PATTERN = /^\d+([.,]\d{1,6})?$/

/** A decimal comma is accepted, as in Angular */
export const toNumber = (value: string): number | undefined => {
  const trimmed = value.trim().replace(',', '.')
  if (trimmed === '') return undefined
  const n = Number(trimmed)
  return Number.isFinite(n) ? n : undefined
}

export const isBlank = (value: string) => value.trim() === ''

export type FieldError =
  | 'required'
  | 'min'
  | 'greaterThanZero'
  | 'withinBounds'
  | 'maxDecimals'
  | 'tooLarge'
  | 'notANumber'

export const MIN_DATE = '2000-01-01'

/** Ten years from today, as a yyyy-MM-dd text (the date pickers' upper limit) */
export const maxDate = (today = new Date()) => {
  const d = new Date(today)
  d.setFullYear(d.getFullYear() + 10)
  return d.toISOString().slice(0, 10)
}

/** `min` is inclusive; `minExclusive` makes the value strictly greater */
const numberError = (
  value: string,
  opts: { required?: boolean; min?: number; greaterThanZero?: boolean }
): FieldError | undefined => {
  if (isBlank(value)) return opts.required ? 'required' : undefined
  const n = toNumber(value)
  if (n === undefined) return 'notANumber'
  if (opts.greaterThanZero && n <= 0) return 'greaterThanZero'
  if (opts.min !== undefined && n < opts.min) return 'min'
  return undefined
}

/** The default must sit between the minimum and the maximum that are set */
export const boundsError = (
  value: string,
  min: string,
  max: string
): FieldError | undefined => {
  const n = toNumber(value)
  if (n === undefined) return undefined
  const lo = toNumber(min)
  const hi = toNumber(max)
  if ((lo !== undefined && n < lo) || (hi !== undefined && n > hi))
    return 'withinBounds'
  return undefined
}

const eirError = (value: string, required: boolean): FieldError | undefined => {
  if (isBlank(value)) return required ? 'required' : undefined
  const n = toNumber(value)
  // A run of digits too long for a number is a value that is too large
  if (n === undefined)
    return SIX_DECIMALS_PATTERN.test(value.trim()) ? 'tooLarge' : 'notANumber'
  // Before the decimals check, so -1 is not reported as having too many
  if (n <= 0) return 'greaterThanZero'
  if (!SIX_DECIMALS_PATTERN.test(value.trim())) return 'maxDecimals'
  if (n >= MAX_CALCULABLE_ANNUAL_EIR) return 'tooLarge'
  return undefined
}

export type Errors = Record<string, FieldError | undefined>

export const detailsErrors = (f: WorkingCapitalFormState): Errors => ({
  name: isBlank(f.name) ? 'required' : undefined,
  shortName: isBlank(f.shortName) ? 'required' : undefined,
  closeDate:
    f.startDate && f.closeDate && f.closeDate < f.startDate
      ? 'withinBounds'
      : undefined,
})

export const currencyErrors = (f: WorkingCapitalFormState): Errors => ({
  currencyCode: isBlank(f.currencyCode) ? 'required' : undefined,
  digitsAfterDecimal: numberError(f.digitsAfterDecimal, {
    required: true,
    min: 0,
  }),
  inMultiplesOf: numberError(f.inMultiplesOf, { required: true, min: 0 }),
})

export const termsErrors = (f: WorkingCapitalFormState): Errors => {
  const errors: Errors = {
    minPrincipal: numberError(f.minPrincipal, { min: 1 }),
    principal:
      numberError(f.principal, { required: true, min: 1 }) ??
      boundsError(f.principal, f.minPrincipal, f.maxPrincipal),
    maxPrincipal: numberError(f.maxPrincipal, { min: 1 }),
    paymentAmountCalculationStrategy: isBlank(f.strategy)
      ? 'required'
      : undefined,
    discount: numberError(f.discount, {
      required: f.strategy !== 'TPV',
      min: 0,
      greaterThanZero: f.strategy !== 'TPV',
    }),
    repaymentEvery: numberError(f.repaymentEvery, { required: true, min: 1 }),
    repaymentFrequencyType: isBlank(f.repaymentFrequencyType)
      ? 'required'
      : undefined,
  }
  if (f.strategy === 'TPV') {
    errors.minPeriodPaymentRate = numberError(f.minPeriodPaymentRate, {
      min: 0,
    })
    errors.periodPaymentRate =
      numberError(f.periodPaymentRate, { required: true, min: 0 }) ??
      boundsError(
        f.periodPaymentRate,
        f.minPeriodPaymentRate,
        f.maxPeriodPaymentRate
      )
    errors.maxPeriodPaymentRate = numberError(f.maxPeriodPaymentRate, {
      min: 0,
    })
  } else if (f.strategy === 'ANNUAL_EIR') {
    errors.minAnnualEir = eirError(f.minAnnualEir, false)
    errors.annualEir =
      eirError(f.annualEir, true) ??
      boundsError(f.annualEir, f.minAnnualEir, f.maxAnnualEir)
    errors.maxAnnualEir = eirError(f.maxAnnualEir, false)
  } else if (f.strategy === 'PAYMENT_AMOUNT') {
    errors.minPaymentAmount = numberError(f.minPaymentAmount, {
      greaterThanZero: true,
    })
    errors.paymentAmount =
      numberError(f.paymentAmount, { required: true, greaterThanZero: true }) ??
      boundsError(f.paymentAmount, f.minPaymentAmount, f.maxPaymentAmount)
    errors.maxPaymentAmount = numberError(f.maxPaymentAmount, {
      greaterThanZero: true,
    })
  }
  return errors
}

export const settingsErrors = (f: WorkingCapitalFormState): Errors => ({
  amortizationType: isBlank(f.amortizationType) ? 'required' : undefined,
  npvDayCount: numberError(f.npvDayCount, { required: true, min: 1 }),
  delinquencyGraceDays: isBlank(f.delinquencyBucketId)
    ? undefined
    : numberError(f.delinquencyGraceDays, { min: 0 }),
  breachGraceDays: isBlank(f.breachId)
    ? undefined
    : numberError(f.breachGraceDays, { min: 0, greaterThanZero: false }),
})

/** Required accounts that are not chosen yet, while the rule asks for them */
export const missingAccounts = (f: WorkingCapitalFormState): string[] =>
  f.accountingRule === 'NONE'
    ? []
    : ACCOUNT_FIELDS.filter(
        field => field.required && isBlank(f.accounts[field.key] ?? '')
      ).map(field => field.key)

/** Advanced rows with only one of the two columns picked */
export const incompleteRows = (
  f: WorkingCapitalFormState
): AdvancedTableKey[] =>
  f.accountingRule === 'NONE' || !f.advancedAccounting
    ? []
    : ADVANCED_TABLES.filter(t =>
        f.advancedTables[t.key].some(
          row => isBlank(row.value) || isBlank(row.account)
        )
      ).map(t => t.key)

export const hasErrors = (errors: Errors) => Object.values(errors).some(Boolean)

// ---------- Payload ----------

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
export const DATE_FORMAT = 'dd MMMM yyyy'

/** 2026-12-31 as "31 December 2026", the format sent with the request */
export const toFineractDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return `${String(d).padStart(2, '0')} ${MONTHS[m - 1]} ${y}`
}

const num = (value: string) => toNumber(value)
const idOrNull = (value: string) => (isBlank(value) ? null : Number(value))

/**
 * The create and update request, built the way the Angular stepper does:
 * only the pricing group of the chosen strategy, bucket and breach settings
 * only with a bucket or breach, the accounts only with accounting on, and no
 * `allowAttributeConfiguration` (a form-only toggle).
 */
/**
 * `edit` sends null for a field the user emptied: Fineract keeps the stored
 * value of a key the request leaves out. A new product leaves them out.
 */
export const buildPayload = (
  f: WorkingCapitalFormState,
  mode: 'create' | 'edit' = 'create'
): Record<string, unknown> => {
  const cleared = mode === 'edit' ? null : undefined
  const payload: Record<string, unknown> = {
    name: f.name.trim(),
    shortName: f.shortName.trim(),
    externalId: f.externalId.trim() || cleared,
    description: f.description || cleared,
    fundId: idOrNull(f.fundId) ?? cleared,
    startDate: f.startDate ? toFineractDate(f.startDate) : cleared,
    closeDate: f.closeDate ? toFineractDate(f.closeDate) : cleared,
    currencyCode: f.currencyCode,
    digitsAfterDecimal: num(f.digitsAfterDecimal),
    inMultiplesOf: num(f.inMultiplesOf),
    minPrincipal: num(f.minPrincipal) ?? cleared,
    principal: num(f.principal),
    maxPrincipal: num(f.maxPrincipal) ?? cleared,
    paymentAmountCalculationStrategy: f.strategy,
    discount: num(f.discount) ?? cleared,
    repaymentEvery: num(f.repaymentEvery),
    repaymentFrequencyType: f.repaymentFrequencyType,
    amortizationType: f.amortizationType,
    npvDayCount: num(f.npvDayCount),
    allowAttributeOverrides: { ...f.allowAttributeOverrides },
    delinquencyBucketId: idOrNull(f.delinquencyBucketId),
    delinquencyGraceDays: isBlank(f.delinquencyBucketId)
      ? null
      : (num(f.delinquencyGraceDays) ?? null),
    delinquencyStartType: isBlank(f.delinquencyBucketId)
      ? null
      : f.delinquencyStartType || null,
    breachId: idOrNull(f.breachId),
    nearBreachId: isBlank(f.breachId) ? null : idOrNull(f.nearBreachId),
    breachGraceDays: isBlank(f.breachId)
      ? null
      : (num(f.breachGraceDays) ?? null),
    breachStartType: isBlank(f.breachId) ? null : f.breachStartType || null,
    paymentAllocation: f.allocations.map(entry => ({
      transactionType: entry.transactionType,
      paymentAllocationOrder: entry.rules.map((paymentAllocationRule, i) => ({
        order: i + 1,
        paymentAllocationRule,
      })),
    })),
    accountingRule: f.accountingRule,
    dateFormat: DATE_FORMAT,
    locale: 'en',
  }
  if (f.strategy === 'TPV') {
    payload.minPeriodPaymentRate = num(f.minPeriodPaymentRate) ?? cleared
    payload.periodPaymentRate = num(f.periodPaymentRate)
    payload.maxPeriodPaymentRate = num(f.maxPeriodPaymentRate) ?? cleared
  } else if (f.strategy === 'ANNUAL_EIR') {
    payload.minAnnualEir = num(f.minAnnualEir) ?? cleared
    payload.annualEir = num(f.annualEir)
    payload.maxAnnualEir = num(f.maxAnnualEir) ?? cleared
  } else if (f.strategy === 'PAYMENT_AMOUNT') {
    payload.minPaymentAmount = num(f.minPaymentAmount) ?? cleared
    payload.paymentAmount = num(f.paymentAmount)
    payload.maxPaymentAmount = num(f.maxPaymentAmount) ?? cleared
  }
  if (f.accountingRule !== 'NONE') {
    for (const field of ACCOUNT_FIELDS) {
      const value = f.accounts[field.key] ?? ''
      if (!isBlank(value)) payload[field.key] = Number(value)
      else if (!field.required) payload[field.key] = cleared
    }
    if (f.advancedAccounting) {
      for (const table of ADVANCED_TABLES) {
        payload[table.key] = f.advancedTables[table.key]
          .filter(row => !isBlank(row.value) && !isBlank(row.account))
          .map(row => ({
            [table.valueKey]: Number(row.value),
            [table.accountKey]: Number(row.account),
          }))
      }
    }
  }
  // Fineract rejects a request that names a field with no value
  for (const key of Object.keys(payload))
    if (payload[key] === undefined) delete payload[key]
  return payload
}
