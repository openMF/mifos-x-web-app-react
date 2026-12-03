/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import type { EnumOptionData } from '@/fineract-api'
import type { AllocationProblem, AllocationTemplate } from './allocationModel'

/**
 * The Fineract codes the products catalogue names. A code Fineract adds later
 * is not in these lists; it shows with the English name the template gives.
 */
export const PAYMENT_RULE_CODES = [
  'PAST_DUE_PENALTY',
  'PAST_DUE_FEE',
  'PAST_DUE_PRINCIPAL',
  'PAST_DUE_INTEREST',
  'DUE_PENALTY',
  'DUE_FEE',
  'DUE_PRINCIPAL',
  'DUE_INTEREST',
  'IN_ADVANCE_PENALTY',
  'IN_ADVANCE_FEE',
  'IN_ADVANCE_PRINCIPAL',
  'IN_ADVANCE_INTEREST',
] as const

export const TRANSACTION_TYPE_CODES = [
  'DEFAULT',
  'REPAYMENT',
  'DOWN_PAYMENT',
  'MERCHANT_ISSUED_REFUND',
  'PAYOUT_REFUND',
  'GOODWILL_CREDIT',
  'CHARGE_REFUND',
  'CHARGE_ADJUSTMENT',
  'WAIVE_INTEREST',
  'CHARGE_PAYMENT',
  'REFUND_FOR_ACTIVE_LOAN',
  'INTEREST_PAYMENT_WAIVER',
  'INTEREST_REFUND',
  'CAPITALIZED_INCOME_ADJUSTMENT',
  'FEE_REFUND',
  'CHARGEBACK',
] as const

export const FUTURE_RULE_CODES = [
  'NEXT_INSTALLMENT',
  'LAST_INSTALLMENT',
  'NEXT_LAST_INSTALLMENT',
  'REAMORTIZATION',
] as const

export const CREDIT_RULE_CODES = [
  'PENALTY',
  'FEE',
  'PRINCIPAL',
  'INTEREST',
] as const

export const CREDIT_STRATEGY_CODES = ['RULE_BASED', 'PRINCIPAL_ONLY'] as const

const isOneOf = <T extends string>(
  list: readonly T[],
  code: string
): code is T => (list as readonly string[]).includes(code)

const templateName = (
  options: Iterable<EnumOptionData> | undefined,
  code: string
) =>
  Array.from(options ?? []).find(option => option.code === code)?.value ?? code

/** Translated names for the codes the payment allocation step shows. */
export const useAllocationLabels = (template: AllocationTemplate) => {
  const { t } = useTranslation('products')
  const transactionType = (code: string) =>
    isOneOf(TRANSACTION_TYPE_CODES, code)
      ? t(`loanProductPaymentAllocation.transactionTypes.${code}`)
      : templateName(
          [
            ...(template.advancedPaymentAllocationTransactionTypes ?? []),
            ...(template.creditAllocationTransactionTypes ?? []),
          ],
          code
        )
  return {
    transactionType,
    paymentRule: (code: string) =>
      isOneOf(PAYMENT_RULE_CODES, code)
        ? t(`loanProductPaymentAllocation.rules.${code}`)
        : templateName(template.advancedPaymentAllocationTypes, code),
    creditRule: (code: string) =>
      isOneOf(CREDIT_RULE_CODES, code)
        ? t(`loanProductPaymentAllocation.creditRules.${code}`)
        : templateName(template.creditAllocationAllocationTypes, code),
    futureRule: (code: string) =>
      isOneOf(FUTURE_RULE_CODES, code)
        ? t(`loanProductPaymentAllocation.futureRules.${code}`)
        : templateName(
            template.advancedPaymentAllocationFutureInstallmentAllocationRules,
            code
          ),
    strategy: (code: string) =>
      isOneOf(CREDIT_STRATEGY_CODES, code)
        ? t(`loanProductPaymentAllocation.strategies.${code}`)
        : templateName(template.creditAllocationStrategyOptions, code),
    /** One sentence saying what to fix, naming the transaction type. */
    problem: (problem: AllocationProblem) =>
      problem.kind === 'missingDefault'
        ? t('loanProductPaymentAllocation.problems.missingDefault')
        : problem.kind === 'ruleCount'
          ? t('loanProductPaymentAllocation.problems.ruleCount', {
              type: transactionType(problem.transactionType),
              expected: problem.expected,
              actual: problem.actual,
            })
          : t(`loanProductPaymentAllocation.problems.${problem.kind}`, {
              type: transactionType(problem.transactionType),
            }),
  }
}

export type AllocationLabels = ReturnType<typeof useAllocationLabels>
