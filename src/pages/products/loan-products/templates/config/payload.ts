/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  ADVANCED_PAYMENT_ALLOCATION_STRATEGY,
  PROGRESSIVE_SCHEDULE,
} from '../../loanScheduleRules'
import {
  GUARANTEE_FUNDS_FIELDS,
  INTEREST_RECALCULATION_FIELDS,
  type FormState,
} from './formState'
import { hiddenDefaultsFor, type TemplateProfile } from './profiles'
import { withRepaymentDays } from './semiMonthly'

/**
 * Turns the wizard's form state into the `POST /loanproducts` fields, as the
 * Angular web app's `buildPayload` (loan-product.config.ts) does for the same
 * template. The tests hold it to Angular's output for the same input.
 */

export type LoanProductPayload = Record<string, unknown>

/** The fields an empty form field takes from the Fineract template. */
const TEMPLATE_DEFAULT_FIELDS = [
  'currencyCode',
  'digitsAfterDecimal',
  'inMultiplesOf',
  'installmentAmountInMultiplesOf',
  'amortizationType',
  'interestType',
  'interestCalculationPeriodType',
  'repaymentFrequencyType',
  'interestRateFrequencyType',
  'repaymentStartDateType',
  'accountingRule',
  'daysInMonthType',
  'daysInYearType',
  'loanScheduleType',
  'loanScheduleProcessingType',
  'transactionProcessingStrategyCode',
  'allowPartialPeriodInterestCalculation',
  'chargeOffBehaviour',
] as const

/** Fields a template without tranches or a balance cap never sends. */
const SINGLE_DISBURSEMENT_DROPS = [
  'multiDisburseLoan',
  'maxTrancheCount',
  'allowFullTermForTranche',
  'disallowExpectedDisbursements',
  'outstandingLoanBalance',
  'allowVariableInstallments',
] as const

/**
 * Fields the template pins and Fineract would take wrongly: the custom days in
 * year strategy only applies to ACTUAL days in year, and the partial period
 * flag would change how a pinned product calculates interest.
 */
const PINNED_DROPS = [
  'daysInYearCustomStrategy',
  'allowPartialPeriodInterestCalculation',
  // UI only: the due and overdue day values are sent instead
  'useGlobalConfigForRepaymentEvent',
] as const

/** Form names Fineract knows by another name. */
const RENAMES = {
  interestFreePeriod: 'graceOnInterestCharged',
  enableBuydownFees: 'enableBuyDownFee',
} as const

/** Display values Fineract only takes as codes. */
const ENUM_CODES: Record<string, Record<string, string>> = {
  loanScheduleProcessingType: {
    Horizontal: 'HORIZONTAL',
    Vertical: 'VERTICAL',
  },
  chargeOffBehaviour: {
    Regular: 'REGULAR',
    'Zero interest after charge-off': 'ZERO_INTEREST',
    'Accelerate maturity to charge-off date': 'ACCELERATE_MATURITY',
  },
}

const ATTRIBUTE_OVERRIDE_PREFIX = 'allowAttributeOverrides.'

/** The refund types a template takes from the Fineract template. */
const REFUND_TYPE_FIELDS = [
  'supportedInterestRefundTypes',
  'supportedFeeRefundTypes',
] as const

const isBlank = (value: unknown) =>
  value === undefined || value === null || value === ''

/** A template field's value: an option's id, or the value itself. */
const templateValue = (template: object | undefined, field: string) => {
  const value = (template as Record<string, unknown> | undefined)?.[field]
  if (value === null || value === undefined) return undefined
  return typeof value === 'object' && 'id' in value ? value.id : value
}

const toFiniteNumber = (value: unknown): number | null => {
  if (typeof value === 'string' && value.trim() === '') return null
  if (typeof value !== 'number' && typeof value !== 'string') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

/** Fineract refuses a grace period as long as the loan or longer. */
const isShorterThanLoan = (grace: unknown, numberOfRepayments: unknown) => {
  const period = toFiniteNumber(grace)
  const repayments = toFiniteNumber(numberOfRepayments)
  return period !== null && repayments !== null && period < repayments
}

/** Refund types as codes: the template gives options, `{ id: 'CODE', … }`. */
const refundTypeCodes = (types: unknown): string[] =>
  Array.isArray(types)
    ? types.flatMap(type => {
        const code =
          typeof type === 'object' && type !== null && 'id' in type
            ? type.id
            : type
        return typeof code === 'string' && code !== '' ? [code] : []
      })
    : []

/** Each charge once, as `{ id }`. */
const chargeReferences = (chargeIds: readonly number[]) =>
  [...new Set(chargeIds)].map(id => ({ id }))

/**
 * The create request fields for a template. The form fills the fields the user
 * sees, the Fineract template fills the ones the form leaves empty, and the
 * template's hidden defaults win over both.
 */
export const buildPayload = (
  state: FormState,
  profile: TemplateProfile,
  template?: object,
  chargeIds: readonly number[] = []
): LoanProductPayload => {
  const withTemplateDefaults: LoanProductPayload = { ...state }
  for (const field of TEMPLATE_DEFAULT_FIELDS) {
    const fromTemplate = templateValue(template, field)
    if (isBlank(withTemplateDefaults[field]) && fromTemplate !== undefined) {
      withTemplateDefaults[field] = fromTemplate
    }
  }
  const payload: LoanProductPayload = {
    ...withTemplateDefaults,
    ...hiddenDefaultsFor(profile),
  }

  // The delinquency bucket's "None" option, sent as no bucket
  if (payload.delinquencyBucketId === '') payload.delinquencyBucketId = null

  // Fineract refuses a Progressive schedule with any strategy but the advanced
  // payment allocation one (LoanProductDataValidator.validateLoanScheduleType).
  // Angular keeps a non-empty form strategy here; this port does not, so a
  // stale strategy can't turn into a refused request.
  payload.transactionProcessingStrategyCode =
    ADVANCED_PAYMENT_ALLOCATION_STRATEGY
  payload.loanScheduleType = PROGRESSIVE_SCHEDULE

  for (const [formName, fineractName] of Object.entries(RENAMES)) {
    if (!(formName in payload)) continue
    payload[fineractName] = payload[formName]
    delete payload[formName]
  }

  payload.charges = chargeReferences(chargeIds)

  // The template's interest and fee refund types, as the codes Fineract reads
  // (LoanProductAssembler takes each entry as a string)
  for (const field of REFUND_TYPE_FIELDS) {
    const refundTypes = refundTypeCodes(templateValue(template, field))
    if (refundTypes.length > 0) {
      payload[field] = refundTypes
    } else {
      delete payload[field]
    }
  }
  payload.chargeOffBehaviour = payload.loanChargeOffBehaviour
  delete payload.loanChargeOffBehaviour

  for (const field of [...SINGLE_DISBURSEMENT_DROPS, ...PINNED_DROPS]) {
    delete payload[field]
  }

  for (const grace of ['graceOnPrincipalPayment', 'graceOnInterestPayment']) {
    if (!isShorterThanLoan(payload[grace], payload.numberOfRepayments)) {
      delete payload[grace]
    }
  }

  // Fineract refuses these while their switch is off
  if (!payload.holdGuaranteeFunds) {
    for (const field of GUARANTEE_FUNDS_FIELDS) delete payload[field]
  }
  if (!payload.isInterestRecalculationEnabled) {
    for (const field of INTEREST_RECALCULATION_FIELDS) delete payload[field]
  }

  for (const [field, codes] of Object.entries(ENUM_CODES)) {
    const value = payload[field]
    if (typeof value === 'string' && value in codes) {
      payload[field] = codes[value]
    }
  }

  const overrides: Record<string, unknown> = {}
  for (const key of Object.keys(payload)) {
    if (!key.startsWith(ATTRIBUTE_OVERRIDE_PREFIX)) continue
    overrides[key.slice(ATTRIBUTE_OVERRIDE_PREFIX.length)] = payload[key]
    delete payload[key]
  }
  if (Object.keys(overrides).length > 0) {
    payload.allowAttributeOverrides = overrides
  }

  return withRepaymentDays(payload)
}
