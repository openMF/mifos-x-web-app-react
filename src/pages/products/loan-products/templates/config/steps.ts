/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { FormKey } from './formState'
import {
  SEMI_MONTHLY_FREQUENCY_TYPE,
  firstRepaymentDayOptions,
  secondRepaymentDayOptions,
} from './semiMonthly'

/**
 * The steps of the loan product template wizard and the fields each one shows,
 * ported from the Angular web app's `FORM_STEPS` (loan-product.config.ts).
 * Only the fields a template shows are listed: the rest of the form state is
 * filled in by its hidden defaults.
 *
 * Fields carry no text. Their label is the translation key
 * `loanProductTemplates.fields.<key>`, and a static option's label is
 * `loanProductTemplates.options.<key>.<value>`.
 */

export type FieldType = 'text' | 'number' | 'select'

/** A list in the Fineract loan product template a select takes its options from. */
export type TemplateOptionSource =
  | 'currencyOptions'
  | 'transactionProcessingStrategyOptions'

export interface TemplateField {
  key: FormKey
  type: FieldType
  /** Required while the field is shown. */
  required?: boolean
  maxLength?: number
  /** Lowest number accepted. */
  min?: number
  /** Decimal places accepted; 0 for whole numbers only. */
  decimals?: number
  options?: readonly (string | number)[]
  optionsFrom?: TemplateOptionSource
  /**
   * Counted in repayment periods: the repayment frequency says how long one
   * period is, so the field is shown with that unit.
   */
  countsRepaymentPeriods?: boolean
  /**
   * How the number of repayments limits the value, as Fineract checks it:
   * `below` it (a grace period) or `atMost` it (the interest free period).
   */
  repaymentsLimit?: 'below' | 'atMost'
}

export type StepId =
  | 'details'
  | 'currency'
  | 'terms'
  | 'settings'
  | 'paymentAllocation'
  | 'charges'
  | 'accounting'
  | 'review'

export type StepKind =
  | 'fields'
  | 'paymentAllocation'
  | 'charges'
  | 'accounting'
  | 'review'

export interface TemplateStep {
  id: StepId
  kind: StepKind
  fields: readonly TemplateField[]
}

/** Interest rate frequency ids: per month and per year. */
const INTEREST_RATE_FREQUENCIES = [2, 3]
/** Repayment frequency ids: days, weeks, semi-monthly and months. */
const REPAYMENT_FREQUENCIES = [0, 1, SEMI_MONTHLY_FREQUENCY_TYPE, 2]
/** Amortization ids: equal principal payments and equal installments. */
const AMORTIZATIONS = [0, 1]
/** Interest method ids: declining balance and flat. */
const INTEREST_METHODS = [0, 1]
/** Interest calculation period ids: daily and same as repayment period. */
const INTEREST_CALCULATION_PERIODS = [0, 1]

/** The steps of the Personal Loan template. */
export const TEMPLATE_STEPS: readonly TemplateStep[] = [
  {
    id: 'details',
    kind: 'fields',
    fields: [
      { key: 'name', type: 'text', required: true, maxLength: 100 },
      { key: 'shortName', type: 'text', required: true, maxLength: 4 },
      { key: 'externalId', type: 'text' },
    ],
  },
  {
    id: 'currency',
    kind: 'fields',
    fields: [
      {
        key: 'currencyCode',
        type: 'select',
        required: true,
        optionsFrom: 'currencyOptions',
      },
    ],
  },
  {
    id: 'terms',
    kind: 'fields',
    fields: [
      { key: 'principal', type: 'number', required: true, min: 1 },
      {
        key: 'numberOfRepayments',
        type: 'number',
        required: true,
        min: 1,
        decimals: 0,
      },
      {
        key: 'interestRatePerPeriod',
        type: 'number',
        required: true,
        min: 0,
        decimals: 6,
      },
      {
        key: 'interestRateFrequencyType',
        type: 'select',
        required: true,
        options: INTEREST_RATE_FREQUENCIES,
      },
      {
        key: 'repaymentEvery',
        type: 'number',
        required: true,
        min: 1,
        decimals: 0,
      },
      {
        key: 'repaymentFrequencyType',
        type: 'select',
        required: true,
        options: REPAYMENT_FREQUENCIES,
      },
      // Shown only on the semi-monthly frequency, where Fineract needs both
      {
        key: 'firstRepaymentDayOfMonth',
        type: 'select',
        required: true,
        options: firstRepaymentDayOptions(),
      },
      {
        key: 'secondRepaymentDayOfMonth',
        type: 'select',
        required: true,
        options: secondRepaymentDayOptions(null),
      },
    ],
  },
  {
    id: 'settings',
    kind: 'fields',
    fields: [
      {
        key: 'amortizationType',
        type: 'select',
        required: true,
        options: AMORTIZATIONS,
      },
      {
        key: 'interestType',
        type: 'select',
        required: true,
        options: INTEREST_METHODS,
      },
      {
        key: 'interestCalculationPeriodType',
        type: 'select',
        options: INTEREST_CALCULATION_PERIODS,
      },
      {
        key: 'transactionProcessingStrategyCode',
        type: 'select',
        required: true,
        optionsFrom: 'transactionProcessingStrategyOptions',
      },
      {
        key: 'graceOnPrincipalPayment',
        type: 'number',
        min: 0,
        decimals: 0,
        countsRepaymentPeriods: true,
        repaymentsLimit: 'below',
      },
      {
        key: 'graceOnInterestPayment',
        type: 'number',
        min: 0,
        decimals: 0,
        countsRepaymentPeriods: true,
        repaymentsLimit: 'below',
      },
      {
        key: 'interestFreePeriod',
        type: 'number',
        min: 0,
        decimals: 0,
        countsRepaymentPeriods: true,
        repaymentsLimit: 'atMost',
      },
    ],
  },
  { id: 'paymentAllocation', kind: 'paymentAllocation', fields: [] },
  { id: 'charges', kind: 'charges', fields: [] },
  { id: 'accounting', kind: 'accounting', fields: [] },
  { id: 'review', kind: 'review', fields: [] },
]
