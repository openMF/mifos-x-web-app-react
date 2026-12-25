/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type clientsEn from '@/locales/en-US/clients.json'

/** Translation keys for the form's field labels */
export type FieldLabelKey =
  keyof (typeof clientsEn)['loanApplication']['fields']

export type EnumOption = { id: number; code?: string; value?: string }

export type LoanChargeOption = {
  id?: number
  chargeId?: number
  name?: string
  amount?: number
  chargeTimeType?: EnumOption
  chargeCalculationType?: EnumOption
  currency?: { code?: string }
}

/** What GET /loans/template gives back, with and without a product */
export type LoanAccountTemplate = {
  clientName?: string
  productOptions?: Array<{ id: number; name: string }>
  loanOfficerId?: number
  loanOfficerOptions?: Array<{ id: number; displayName: string }>
  loanPurposeOptions?: Array<{ id: number; name: string }>
  fundId?: number
  fundOptions?: Array<{ id: number; name: string }>
  currency?: { code?: string }
  principal?: number
  numberOfRepayments?: number
  repaymentEvery?: number
  repaymentFrequencyType?: EnumOption
  interestRatePerPeriod?: number
  interestRateFrequencyType?: EnumOption
  isLoanProductLinkedToFloatingRate?: boolean
  // whether the product lets a loan follow the floating rate over time
  isFloatingInterestRate?: boolean
  interestRateDifferential?: number
  amortizationType?: EnumOption
  interestType?: EnumOption
  interestCalculationPeriodType?: EnumOption
  transactionProcessingStrategyCode?: string
  repaymentFrequencyTypeOptions?: EnumOption[]
  amortizationTypeOptions?: EnumOption[]
  interestTypeOptions?: EnumOption[]
  interestCalculationPeriodTypeOptions?: EnumOption[]
  transactionProcessingStrategyOptions?: Array<{ code: string; name: string }>
  charges?: LoanChargeOption[]
  chargeOptions?: LoanChargeOption[]
  product?: {
    minPrincipal?: number
    maxPrincipal?: number
    minNumberOfRepayments?: number
    maxNumberOfRepayments?: number
    minInterestRatePerPeriod?: number
    maxInterestRatePerPeriod?: number
    minDifferentialLendingRate?: number
    maxDifferentialLendingRate?: number
  }
}

export type LoanCharge = {
  chargeId: number
  name?: string
  calculationType?: string
  timeType?: EnumOption
  amount?: number
  dueDate?: string
}

export type LoanAccountForm = {
  productId?: number
  loanOfficerId?: number
  loanPurposeId?: number
  fundId?: number
  externalId: string
  submittedOnDate: string
  expectedDisbursementDate: string
  principal?: number
  numberOfRepayments?: number
  repaymentEvery?: number
  repaymentFrequencyType?: number
  interestRatePerPeriod?: number
  interestRateDifferential?: number
  isLoanProductLinkedToFloatingRate?: boolean
  isFloatingInterestRate?: boolean
  amortizationType?: number
  interestType?: number
  interestCalculationPeriodType?: number
  transactionProcessingStrategyCode: string
  charges: LoanCharge[]
}

export type LoanAccountStepProps = {
  formData: LoanAccountForm
  onChange: (form: LoanAccountForm) => void
  productTemplate?: LoanAccountTemplate
}

// Semi monthly repayments need two days of the month more, which this form
// does not ask for, so that frequency is not offered
const SEMI_MONTHLY = 6

export const repaymentFrequencyOptions = (template?: LoanAccountTemplate) =>
  (template?.repaymentFrequencyTypeOptions ?? []).filter(
    option => option.id !== SEMI_MONTHLY
  )

/** The officer can pick the floating rate only when the product allows it */
export const allowsFloatingRateChoice = (template?: LoanAccountTemplate) =>
  Boolean(
    template?.isLoanProductLinkedToFloatingRate &&
    template?.isFloatingInterestRate
  )

/** Whether Fineract queued the command for a checker instead of running it */
export const isPendingApproval = (response: unknown) => {
  if (!response || typeof response !== 'object') return false
  const { resourceId, commandId, rollbackTransaction } = response as {
    resourceId?: unknown
    commandId?: unknown
    rollbackTransaction?: unknown
  }
  return (
    rollbackTransaction === true || (commandId != null && resourceId == null)
  )
}

const CHARGE_TIME_SPECIFIED_DUE_DATE = 'chargeTimeType.specifiedDueDate'

/** A charge for a specified due date needs that date */
export const chargeNeedsDate = (charge: LoanCharge) =>
  charge.timeType?.code === CHARGE_TIME_SPECIFIED_DUE_DATE

export const toLoanCharge = (charge: LoanChargeOption): LoanCharge => ({
  chargeId: charge.chargeId ?? charge.id ?? 0,
  name: charge.name,
  calculationType: charge.chargeCalculationType?.value,
  timeType: charge.chargeTimeType,
  amount: charge.amount,
})

export const createInitialForm = (businessDate: string): LoanAccountForm => ({
  externalId: '',
  submittedOnDate: businessDate,
  expectedDisbursementDate: businessDate,
  transactionProcessingStrategyCode: '',
  charges: [],
})

/** Fills the terms with the product's defaults, like the Angular web app */
export const applyProductTemplate = (
  form: LoanAccountForm,
  template: LoanAccountTemplate
): LoanAccountForm => {
  const frequency = template.repaymentFrequencyType?.id
  return {
    ...form,
    loanOfficerId: template.loanOfficerId,
    loanPurposeId: undefined,
    fundId: template.fundId,
    principal: template.principal,
    numberOfRepayments: template.numberOfRepayments,
    repaymentEvery: template.repaymentEvery,
    repaymentFrequencyType: frequency === SEMI_MONTHLY ? undefined : frequency,
    // a product on a floating rate has no rate of its own, only a differential
    isLoanProductLinkedToFloatingRate:
      template.isLoanProductLinkedToFloatingRate,
    // the loan does not follow the rate unless the officer asks for it
    isFloatingInterestRate: template.isLoanProductLinkedToFloatingRate
      ? false
      : undefined,
    interestRatePerPeriod: template.isLoanProductLinkedToFloatingRate
      ? undefined
      : template.interestRatePerPeriod,
    interestRateDifferential: template.interestRateDifferential,
    amortizationType: template.amortizationType?.id,
    interestType: template.interestType?.id,
    interestCalculationPeriodType: template.interestCalculationPeriodType?.id,
    transactionProcessingStrategyCode:
      template.transactionProcessingStrategyCode ?? '',
    // the product's charges are added for the officer, who can change or
    // remove them on the Charges step
    charges: (template.charges ?? []).map(toLoanCharge),
  }
}

/** The loan term, like Angular: number of repayments times repaid every */
export const loanTerm = (form: LoanAccountForm) =>
  form.numberOfRepayments !== undefined && form.repaymentEvery !== undefined
    ? form.numberOfRepayments * form.repaymentEvery
    : undefined

export const toSelectOptions = (options: EnumOption[] | undefined) =>
  (options ?? []).map(option => ({
    id: option.id.toString(),
    name: option.value ?? option.id.toString(),
  }))

/** Turns an input's text into a number, keeping an empty input unset */
export const toOptionalNumber = (value: string) =>
  value === '' ? undefined : Number(value)

/** Builds the POST /loans request for an individual loan */
export const buildLoanAccountRequest = (
  form: LoanAccountForm,
  clientId: number
) => ({
  clientId,
  productId: form.productId,
  loanType: 'individual',
  submittedOnDate: form.submittedOnDate,
  expectedDisbursementDate: form.expectedDisbursementDate,
  principal: form.principal,
  loanTermFrequency: loanTerm(form),
  loanTermFrequencyType: form.repaymentFrequencyType,
  numberOfRepayments: form.numberOfRepayments,
  repaymentEvery: form.repaymentEvery,
  repaymentFrequencyType: form.repaymentFrequencyType,
  // Fineract takes the differential for a product on a floating rate
  ...(form.isLoanProductLinkedToFloatingRate
    ? {
        interestRateDifferential: form.interestRateDifferential,
        isFloatingInterestRate: form.isFloatingInterestRate === true,
      }
    : { interestRatePerPeriod: form.interestRatePerPeriod }),
  amortizationType: form.amortizationType,
  interestType: form.interestType,
  interestCalculationPeriodType: form.interestCalculationPeriodType,
  transactionProcessingStrategyCode: form.transactionProcessingStrategyCode,
  // optional fields are only sent when they are filled in
  ...(form.loanOfficerId !== undefined && {
    loanOfficerId: form.loanOfficerId,
  }),
  ...(form.loanPurposeId !== undefined && {
    loanPurposeId: form.loanPurposeId,
  }),
  ...(form.fundId !== undefined && { fundId: form.fundId }),
  ...(form.externalId.trim() && { externalId: form.externalId.trim() }),
  charges: form.charges.map(charge => ({
    chargeId: charge.chargeId,
    amount: charge.amount,
    ...(chargeNeedsDate(charge) && { dueDate: charge.dueDate }),
  })),
  locale: 'en',
  dateFormat: 'yyyy-MM-dd',
})
