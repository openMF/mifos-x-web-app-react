/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type savingsEn from '@/locales/en-US/savings.json'
import { dateArrayToInputValue, inputToFineractDate } from '@/lib/date-utils'

/** Translation keys for the form's field labels */
export type FieldLabelKey = keyof (typeof savingsEn)['application']['fields']

/** A Fineract enum option such as { id: 1, code: '...', value: 'Daily' } */
export type EnumOption = { id: number; code?: string; value?: string }

export type ChargeOption = {
  id: number
  name?: string
  amount?: number
  currency?: { code?: string }
  chargeTimeType?: EnumOption
  chargeCalculationType?: EnumOption
  /** [month, day] */
  feeOnMonthDay?: number[]
  feeInterval?: number
}

/**
 * GET /savingsaccounts/template. Without a productId it only lists the
 * products; with one it also carries that product's terms, charges and
 * options. The spec types only a few of these fields, so they are described
 * here.
 */
export type SavingsAccountTemplate = {
  clientName?: string
  groupName?: string
  productOptions?: { id: number; name?: string }[]
  fieldOfficerOptions?: { id: number; displayName?: string }[]
  currency?: { code: string; decimalPlaces?: number; displaySymbol?: string }
  nominalAnnualInterestRate?: number
  interestCompoundingPeriodType?: EnumOption
  interestPostingPeriodType?: EnumOption
  interestCalculationType?: EnumOption
  interestCalculationDaysInYearType?: EnumOption
  minRequiredOpeningBalance?: number
  lockinPeriodFrequency?: number
  lockinPeriodFrequencyType?: EnumOption
  withdrawalFeeForTransfers?: boolean
  allowOverdraft?: boolean
  overdraftLimit?: number
  nominalAnnualInterestRateOverdraft?: number
  minOverdraftForInterestCalculation?: number
  enforceMinRequiredBalance?: boolean
  minRequiredBalance?: number
  minBalanceForInterestCalculation?: number
  /** The product's own charges, which a new account starts with */
  charges?: (Omit<ChargeOption, 'id'> & { chargeId: number })[]
  /** Every charge that can be added to a savings account */
  chargeOptions?: ChargeOption[]
  interestCompoundingPeriodTypeOptions?: EnumOption[]
  interestPostingPeriodTypeOptions?: EnumOption[]
  interestCalculationTypeOptions?: EnumOption[]
  interestCalculationDaysInYearTypeOptions?: EnumOption[]
  lockinPeriodFrequencyTypeOptions?: EnumOption[]
}

/** A charge on the application, with the values the user can change */
export type AccountCharge = {
  chargeId: number
  name?: string
  calculationType?: string
  timeType?: EnumOption
  amount?: number
  /** yyyy-MM-dd; only its day and month are sent for a yearly date */
  date?: string
  feeInterval?: number
}

export type SavingsAccountForm = {
  productId?: number
  /** yyyy-MM-dd */
  submittedOnDate: string
  fieldOfficerId?: number
  externalId: string
  nominalAnnualInterestRate?: number
  interestCompoundingPeriodType?: number
  interestPostingPeriodType?: number
  interestCalculationType?: number
  interestCalculationDaysInYearType?: number
  minRequiredOpeningBalance?: number
  lockinPeriodFrequency?: number
  lockinPeriodFrequencyType?: number
  withdrawalFeeForTransfers: boolean
  allowOverdraft: boolean
  overdraftLimit?: number
  nominalAnnualInterestRateOverdraft?: number
  minOverdraftForInterestCalculation?: number
  enforceMinRequiredBalance: boolean
  minRequiredBalance?: number
  charges: AccountCharge[]
}

export type SavingsAccountStepProps = {
  formData: SavingsAccountForm
  onChange: (form: SavingsAccountForm) => void
  /** The template for the selected product */
  productTemplate?: SavingsAccountTemplate
}

const CHARGE_TIME_SPECIFIED_DUE_DATE = 'chargeTimeType.specifiedDueDate'
const CHARGE_TIME_ANNUAL_FEE = 'chargeTimeType.annualFee'
const CHARGE_TIME_MONTHLY_FEE = 'chargeTimeType.monthlyFee'
const CHARGE_TIME_WEEKLY_FEE = 'chargeTimeType.weeklyFee'

const hasTimeType = (charge: AccountCharge, ...codes: string[]) =>
  codes.includes(charge.timeType?.code ?? '')

/** Charges whose date is sent as a day and month, without a year */
export const chargeUsesMonthDay = (charge: AccountCharge) =>
  hasTimeType(charge, CHARGE_TIME_ANNUAL_FEE, CHARGE_TIME_MONTHLY_FEE)

/** Charges that are collected on a date the user picks */
export const chargeNeedsDate = (charge: AccountCharge) =>
  chargeUsesMonthDay(charge) ||
  hasTimeType(charge, CHARGE_TIME_SPECIFIED_DUE_DATE, CHARGE_TIME_WEEKLY_FEE)

/** Charges that repeat every few weeks or months */
export const chargeNeedsInterval = (charge: AccountCharge) =>
  hasTimeType(charge, CHARGE_TIME_MONTHLY_FEE, CHARGE_TIME_WEEKLY_FEE)

export const createInitialForm = (
  submittedOnDate: string
): SavingsAccountForm => ({
  submittedOnDate,
  externalId: '',
  withdrawalFeeForTransfers: false,
  allowOverdraft: false,
  enforceMinRequiredBalance: false,
  charges: [],
})

/** The year to show a yearly date in: this one, or the next with a 29 February */
const yearFor = ([month, day]: number[], year: number): number =>
  month === 2 && day === 29 && new Date(year, 1, 29).getMonth() !== 1
    ? yearFor([month, day], year + 1)
    : year

/** A charge from the template as a row of the application */
export const toAccountCharge = (
  charge: Omit<ChargeOption, 'id'>,
  chargeId: number,
  year: number
): AccountCharge => ({
  chargeId,
  name: charge.name,
  calculationType: charge.chargeCalculationType?.value,
  timeType: charge.chargeTimeType,
  amount: charge.amount,
  date: charge.feeOnMonthDay
    ? dateArrayToInputValue([
        yearFor(charge.feeOnMonthDay, year),
        ...charge.feeOnMonthDay,
      ])
    : undefined,
  feeInterval: charge.feeInterval,
})

/**
 * Fills the terms and charges with the selected product's, like the Angular
 * web app does when a product is picked. The submitted date and external id
 * the user already entered are kept.
 */
export const applyProductTemplate = (
  form: SavingsAccountForm,
  template: SavingsAccountTemplate
): SavingsAccountForm => ({
  productId: form.productId,
  submittedOnDate: form.submittedOnDate,
  externalId: form.externalId,
  nominalAnnualInterestRate: template.nominalAnnualInterestRate,
  interestCompoundingPeriodType: template.interestCompoundingPeriodType?.id,
  interestPostingPeriodType: template.interestPostingPeriodType?.id,
  interestCalculationType: template.interestCalculationType?.id,
  interestCalculationDaysInYearType:
    template.interestCalculationDaysInYearType?.id,
  minRequiredOpeningBalance: template.minRequiredOpeningBalance,
  lockinPeriodFrequency: template.lockinPeriodFrequency,
  lockinPeriodFrequencyType: template.lockinPeriodFrequencyType?.id,
  withdrawalFeeForTransfers: template.withdrawalFeeForTransfers ?? false,
  allowOverdraft: template.allowOverdraft ?? false,
  overdraftLimit: template.overdraftLimit,
  nominalAnnualInterestRateOverdraft:
    template.nominalAnnualInterestRateOverdraft,
  minOverdraftForInterestCalculation:
    template.minOverdraftForInterestCalculation,
  enforceMinRequiredBalance: template.enforceMinRequiredBalance ?? false,
  minRequiredBalance: template.minRequiredBalance,
  charges: (template.charges ?? []).map(charge =>
    toAccountCharge(charge, charge.chargeId, new Date().getFullYear())
  ),
})

const REQUIRED_TERMS = [
  'nominalAnnualInterestRate',
  'interestCompoundingPeriodType',
  'interestPostingPeriodType',
  'interestCalculationType',
  'interestCalculationDaysInYearType',
] as const

const AMOUNT_TERMS = [
  'nominalAnnualInterestRate',
  'minRequiredOpeningBalance',
  'lockinPeriodFrequency',
  'minRequiredBalance',
] as const

const OVERDRAFT_TERMS = [
  'minOverdraftForInterestCalculation',
  'nominalAnnualInterestRateOverdraft',
  'overdraftLimit',
] as const

/** The first term that is missing or negative, or null when they can be sent */
export const termsError = (
  form: SavingsAccountForm
): { field: FieldLabelKey; rule: 'required' | 'nonNegative' } | null => {
  const missing = REQUIRED_TERMS.find(field => form[field] === undefined)
  if (missing) return { field: missing, rule: 'required' }
  if (
    form.lockinPeriodFrequency !== undefined &&
    form.lockinPeriodFrequencyType === undefined
  ) {
    return { field: 'lockinPeriodFrequencyType', rule: 'required' }
  }
  const negative = [
    ...AMOUNT_TERMS,
    ...(form.allowOverdraft ? OVERDRAFT_TERMS : []),
  ].find(field => (form[field] ?? 0) < 0)
  return negative ? { field: negative, rule: 'nonNegative' } : null
}

/** The first charge missing a value, or null when they can be sent */
export const chargesError = (
  form: SavingsAccountForm
): {
  charge: string
  rule: 'chargeAmount' | 'chargeDate' | 'chargeInterval'
} | null => {
  for (const charge of form.charges) {
    const name = charge.name ?? String(charge.chargeId)
    // Fineract refuses a charge of zero or less
    if (charge.amount === undefined || charge.amount <= 0) {
      return { charge: name, rule: 'chargeAmount' }
    }
    if (chargeNeedsDate(charge) && !charge.date) {
      return { charge: name, rule: 'chargeDate' }
    }
    // Fineract takes whole numbers from 1 to 12, and uses the charge's own interval when none is
    // sent, which would not match the Preview
    const interval = charge.feeInterval ?? 0
    if (
      chargeNeedsInterval(charge) &&
      (!Number.isInteger(interval) || interval < 1 || interval > 12)
    ) {
      return { charge: name, rule: 'chargeInterval' }
    }
  }
  return null
}

export const toSelectOptions = (options: EnumOption[] | undefined) =>
  (options ?? []).map(option => ({
    id: option.id.toString(),
    name: option.value ?? option.id.toString(),
  }))

/** Turns an input's text into a number, keeping an empty input unset */
export const toOptionalNumber = (value: string) =>
  value === '' ? undefined : Number(value)

/** Drops unset fields, since Fineract rejects some of them when sent blank */
const withoutBlanks = <T extends Record<string, unknown>>(value: T) =>
  Object.fromEntries(
    Object.entries(value).filter(
      ([, field]) => field !== undefined && field !== null && field !== ''
    )
  ) as Partial<T>

/** yyyy-MM-dd to the dd MMMM a yearly charge date is sent in */
const toMonthDay = (isoDate?: string) =>
  inputToFineractDate(isoDate)?.replace(/ \d+$/, '')

/**
 * The terms the user may leave empty. Fineract uses the product's value for a
 * term that is not sent, so one the user cleared is sent as null.
 */
const optionalTerms = (
  form: SavingsAccountForm,
  product: SavingsAccountTemplate
) => {
  const terms: Record<string, number | null> = {}
  const add = (name: string, value?: number, productValue?: number) => {
    if (value !== undefined) terms[name] = value
    else if (productValue != null) terms[name] = null
  }
  add(
    'minRequiredOpeningBalance',
    form.minRequiredOpeningBalance,
    product.minRequiredOpeningBalance
  )
  add('minRequiredBalance', form.minRequiredBalance, product.minRequiredBalance)
  // The overdraft terms are hidden while overdraft is not allowed
  if (form.allowOverdraft) {
    add('overdraftLimit', form.overdraftLimit, product.overdraftLimit)
    add(
      'nominalAnnualInterestRateOverdraft',
      form.nominalAnnualInterestRateOverdraft,
      product.nominalAnnualInterestRateOverdraft
    )
    add(
      'minOverdraftForInterestCalculation',
      form.minOverdraftForInterestCalculation,
      product.minOverdraftForInterestCalculation
    )
  }
  // Fineract refuses a lock-in period above 3 on an application, but takes
  // any from the product, so an unchanged one is left out
  const period = form.lockinPeriodFrequency
  const type = period === undefined ? undefined : form.lockinPeriodFrequencyType
  if (
    period !== (product.lockinPeriodFrequency ?? undefined) ||
    type !== (product.lockinPeriodFrequencyType?.id ?? undefined)
  ) {
    terms.lockinPeriodFrequency = period ?? null
    terms.lockinPeriodFrequencyType = type ?? null
  }
  return terms
}

/** The POST /savingsaccounts body */
export const buildSavingsAccountRequest = (
  form: SavingsAccountForm,
  owner: { clientId: number } | { groupId: number },
  product: SavingsAccountTemplate
) => ({
  ...owner,
  ...optionalTerms(form, product),
  ...withoutBlanks({
    productId: form.productId,
    submittedOnDate: inputToFineractDate(form.submittedOnDate),
    fieldOfficerId: form.fieldOfficerId,
    externalId: form.externalId.trim(),
    nominalAnnualInterestRate: form.nominalAnnualInterestRate,
    interestCompoundingPeriodType: form.interestCompoundingPeriodType,
    interestPostingPeriodType: form.interestPostingPeriodType,
    interestCalculationType: form.interestCalculationType,
    interestCalculationDaysInYearType: form.interestCalculationDaysInYearType,
  }),
  withdrawalFeeForTransfers: form.withdrawalFeeForTransfers,
  allowOverdraft: form.allowOverdraft,
  enforceMinRequiredBalance: form.enforceMinRequiredBalance,
  charges: form.charges.map(charge =>
    withoutBlanks({
      chargeId: charge.chargeId,
      amount: charge.amount,
      ...(chargeUsesMonthDay(charge)
        ? { feeOnMonthDay: toMonthDay(charge.date) }
        : { dueDate: inputToFineractDate(charge.date) }),
      feeInterval: charge.feeInterval,
    })
  ),
  dateFormat: 'dd MMMM yyyy',
  monthDayFormat: 'dd MMMM',
  locale: 'en',
})
