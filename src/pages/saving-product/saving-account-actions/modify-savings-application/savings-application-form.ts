/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { dateArrayToInputValue, inputToFineractDate } from '@/lib/date-utils'

type Option = { id?: number; value?: string; name?: string }

/**
 * The fields of a savings account, or of the savings account template for a
 * product, that the Modify Application form reads.
 */
export type SavingsApplicationSource = {
  clientId?: number
  groupId?: number
  savingsProductId?: number
  fieldOfficerId?: number
  externalId?: string
  timeline?: { submittedOnDate?: number[] }
  nominalAnnualInterestRate?: number
  interestCompoundingPeriodType?: Option
  interestPostingPeriodType?: Option
  interestCalculationType?: Option
  interestCalculationDaysInYearType?: Option
  minRequiredOpeningBalance?: number
  lockinPeriodFrequency?: number
  lockinPeriodFrequencyType?: Option
  withdrawalFeeForTransfers?: boolean
  allowOverdraft?: boolean
  overdraftLimit?: number
  nominalAnnualInterestRateOverdraft?: number
  minOverdraftForInterestCalculation?: number
  enforceMinRequiredBalance?: boolean
  minRequiredBalance?: number
}

/** The form's values, as the inputs hold them */
export type SavingsApplicationValues = {
  productId: string
  submittedOnDate: string
  fieldOfficerId: string
  externalId: string
  nominalAnnualInterestRate: string
  interestCompoundingPeriodType: string
  interestPostingPeriodType: string
  interestCalculationType: string
  interestCalculationDaysInYearType: string
  minRequiredOpeningBalance: string
  lockinPeriodFrequency: string
  lockinPeriodFrequencyType: string
  withdrawalFeeForTransfers: boolean
  allowOverdraft: boolean
  overdraftLimit: string
  nominalAnnualInterestRateOverdraft: string
  minOverdraftForInterestCalculation: string
  enforceMinRequiredBalance: boolean
  minRequiredBalance: string
}

const text = (value?: number | null) => (value == null ? '' : String(value))
const optionId = (option?: Option) => text(option?.id)

/** The terms a product (or the account itself) sets */
export function termsFrom(
  source: SavingsApplicationSource
): Omit<
  SavingsApplicationValues,
  'productId' | 'submittedOnDate' | 'fieldOfficerId' | 'externalId'
> {
  return {
    nominalAnnualInterestRate: text(source.nominalAnnualInterestRate),
    interestCompoundingPeriodType: optionId(
      source.interestCompoundingPeriodType
    ),
    interestPostingPeriodType: optionId(source.interestPostingPeriodType),
    interestCalculationType: optionId(source.interestCalculationType),
    interestCalculationDaysInYearType: optionId(
      source.interestCalculationDaysInYearType
    ),
    minRequiredOpeningBalance: text(source.minRequiredOpeningBalance),
    lockinPeriodFrequency: text(source.lockinPeriodFrequency),
    lockinPeriodFrequencyType: optionId(source.lockinPeriodFrequencyType),
    withdrawalFeeForTransfers: Boolean(source.withdrawalFeeForTransfers),
    allowOverdraft: Boolean(source.allowOverdraft),
    overdraftLimit: text(source.overdraftLimit),
    nominalAnnualInterestRateOverdraft: text(
      source.nominalAnnualInterestRateOverdraft
    ),
    minOverdraftForInterestCalculation: text(
      source.minOverdraftForInterestCalculation
    ),
    enforceMinRequiredBalance: Boolean(source.enforceMinRequiredBalance),
    minRequiredBalance: text(source.minRequiredBalance),
  }
}

/** The form filled in from the application as it was submitted */
export function valuesFromAccount(
  account: SavingsApplicationSource
): SavingsApplicationValues {
  return {
    productId: text(account.savingsProductId),
    submittedOnDate: dateArrayToInputValue(account.timeline?.submittedOnDate),
    // Fineract sends 0 when no field officer is assigned
    fieldOfficerId: account.fieldOfficerId
      ? String(account.fieldOfficerId)
      : '',
    externalId: account.externalId ?? '',
    ...termsFrom(account),
  }
}

type FieldKey = keyof SavingsApplicationValues

const REQUIRED: FieldKey[] = [
  'productId',
  'submittedOnDate',
  'nominalAnnualInterestRate',
  'interestCompoundingPeriodType',
  'interestPostingPeriodType',
  'interestCalculationType',
  'interestCalculationDaysInYearType',
]

const NON_NEGATIVE: FieldKey[] = [
  'nominalAnnualInterestRate',
  'minRequiredOpeningBalance',
  'lockinPeriodFrequency',
  'minRequiredBalance',
  'overdraftLimit',
  'nominalAnnualInterestRateOverdraft',
  'minOverdraftForInterestCalculation',
]

/** The overdraft terms, which are only shown and sent while overdraft is allowed */
const OVERDRAFT_TERMS: FieldKey[] = [
  'overdraftLimit',
  'nominalAnnualInterestRateOverdraft',
  'minOverdraftForInterestCalculation',
]

/** What is wrong with a field of the form */
export type SavingsApplicationError = {
  field: FieldKey
  rule: 'required' | 'nonNegative'
}

/** What is wrong with the form, as in the Angular web app; null when it can be sent */
export function validationError(
  values: SavingsApplicationValues
): SavingsApplicationError | null {
  for (const field of REQUIRED) {
    if (!String(values[field]).trim()) return { field, rule: 'required' }
  }
  for (const field of NON_NEGATIVE) {
    // hidden overdraft terms are not sent, so they are not checked either
    if (!values.allowOverdraft && OVERDRAFT_TERMS.includes(field)) continue
    const value = String(values[field]).trim()
    if (value && !(Number(value) >= 0)) return { field, rule: 'nonNegative' }
  }
  return null
}

/** A number, or null so Fineract clears a field that was emptied */
const numberOrNull = (value: string) =>
  value.trim() === '' ? null : Number(value)

/**
 * The body of PUT /savingsaccounts/{id}, with the same fields as the Angular
 * web app. Charges are left out, so Fineract keeps the application's
 * charges: they are changed on the Charges tab.
 */
export function buildModifyPayload(
  values: SavingsApplicationValues,
  owner: { clientId?: number; groupId?: number }
) {
  return {
    ...(owner.clientId
      ? { clientId: owner.clientId }
      : { groupId: owner.groupId }),
    productId: Number(values.productId),
    submittedOnDate: inputToFineractDate(values.submittedOnDate),
    fieldOfficerId: numberOrNull(values.fieldOfficerId),
    externalId: values.externalId.trim() || null,
    nominalAnnualInterestRate: Number(values.nominalAnnualInterestRate),
    interestCompoundingPeriodType: Number(values.interestCompoundingPeriodType),
    interestPostingPeriodType: Number(values.interestPostingPeriodType),
    interestCalculationType: Number(values.interestCalculationType),
    interestCalculationDaysInYearType: Number(
      values.interestCalculationDaysInYearType
    ),
    minRequiredOpeningBalance: numberOrNull(values.minRequiredOpeningBalance),
    lockinPeriodFrequency: numberOrNull(values.lockinPeriodFrequency),
    lockinPeriodFrequencyType: numberOrNull(values.lockinPeriodFrequencyType),
    withdrawalFeeForTransfers: values.withdrawalFeeForTransfers,
    allowOverdraft: values.allowOverdraft,
    // the overdraft terms are only sent while overdraft is allowed
    ...(values.allowOverdraft
      ? {
          overdraftLimit: numberOrNull(values.overdraftLimit),
          nominalAnnualInterestRateOverdraft: numberOrNull(
            values.nominalAnnualInterestRateOverdraft
          ),
          minOverdraftForInterestCalculation: numberOrNull(
            values.minOverdraftForInterestCalculation
          ),
        }
      : {}),
    enforceMinRequiredBalance: values.enforceMinRequiredBalance,
    minRequiredBalance: numberOrNull(values.minRequiredBalance),
    locale: 'en',
    dateFormat: 'dd MMMM yyyy',
  }
}
