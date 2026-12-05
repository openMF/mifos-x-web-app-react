/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type {
  AdvancedPaymentData,
  CreditAllocationData,
  EnumOptionData,
  GetLoanProductsTemplateResponse,
  PostLoanProductsRequest,
} from '@/fineract-api'
import { isAdvancedStrategy } from '../../loanScheduleRules'

/**
 * Advanced payment allocation of a loan product: in which order each
 * transaction type pays the parts of an installment. Pure functions only, so
 * the classic form and the template wizard share the rules and the payload.
 *
 * The state holds Fineract codes, never labels: the step looks the labels up
 * when it renders, and the state stays plain data a draft can be saved from.
 */

export const DEFAULT_TRANSACTION_TYPE = 'DEFAULT'

export type CreditAllocationStrategy = 'RULE_BASED' | 'PRINCIPAL_ONLY'

/** Fineract requires every payment allocation to list all 12 rules once. */
export const PAYMENT_RULE_COUNT = 12
/** Fineract requires a rule-based credit allocation to list all 4 rules once. */
export const CREDIT_RULE_COUNT = 4

export interface PaymentAllocationTab {
  kind: 'payment'
  transactionType: string
  /** Payment allocation rule codes, first paid first. */
  order: string[]
  futureInstallmentRule: string
}

export interface CreditAllocationTab {
  kind: 'credit'
  transactionType: string
  strategy: CreditAllocationStrategy
  /**
   * Credit allocation rule codes. Kept under "Principal only" too, so
   * switching back to "Rule based" restores the order.
   */
  order: string[]
}

export type AllocationTab = PaymentAllocationTab | CreditAllocationTab

/** The DEFAULT payment allocation comes first. */
export type AllocationState = AllocationTab[]

/**
 * The template fields the step reads. `creditAllocationStrategyOptions` is
 * missing from the generated client although Fineract sends it.
 */
export type AllocationTemplate = Pick<
  GetLoanProductsTemplateResponse,
  | 'advancedPaymentAllocationTransactionTypes'
  | 'advancedPaymentAllocationTypes'
  | 'advancedPaymentAllocationFutureInstallmentAllocationRules'
  | 'creditAllocationTransactionTypes'
  | 'creditAllocationAllocationTypes'
> & { creditAllocationStrategyOptions?: EnumOptionData[] }

/** `creditAllocationStrategy` is missing from the generated client. */
export type CreditAllocationPayload = CreditAllocationData & {
  creditAllocationStrategy: CreditAllocationStrategy
}

export interface AllocationPayload {
  paymentAllocation: AdvancedPaymentData[]
  creditAllocation: CreditAllocationPayload[]
}

const codes = (options?: Iterable<EnumOptionData>) =>
  Array.from(options ?? []).flatMap(option =>
    option.code ? [option.code] : []
  )

/** A DEFAULT allocation in the template's order, as Fineract suggests it. */
export const initialAllocations = (
  template: AllocationTemplate
): AllocationState => [
  {
    kind: 'payment',
    transactionType: DEFAULT_TRANSACTION_TYPE,
    order: codes(template.advancedPaymentAllocationTypes),
    futureInstallmentRule:
      codes(
        template.advancedPaymentAllocationFutureInstallmentAllocationRules
      )[0] ?? '',
  },
]

export interface AddableTransactionType {
  code: string
  kind: AllocationTab['kind']
}

/** The transaction types that can still get their own allocation. */
export const addableTransactionTypes = (
  state: AllocationState,
  template: AllocationTemplate
): AddableTransactionType[] => {
  const taken = new Set(state.map(tab => tab.transactionType))
  const free = (code: string) => !taken.has(code)
  return [
    ...codes(template.advancedPaymentAllocationTransactionTypes)
      .filter(code => code !== DEFAULT_TRANSACTION_TYPE && free(code))
      .map(code => ({ code, kind: 'payment' as const })),
    ...codes(template.creditAllocationTransactionTypes)
      .filter(free)
      .map(code => ({ code, kind: 'credit' as const })),
  ]
}

export type AllocationAction =
  | { type: 'reset'; template: AllocationTemplate }
  | {
      type: 'add'
      transactionType: AddableTransactionType
      template: AllocationTemplate
    }
  | { type: 'remove'; transactionType: string }
  | { type: 'move'; transactionType: string; from: number; to: number }
  | { type: 'setFutureRule'; transactionType: string; rule: string }
  | {
      type: 'setCreditStrategy'
      transactionType: string
      strategy: CreditAllocationStrategy
    }

const moveItem = (list: string[], from: number, to: number) => {
  if (from === to || from < 0 || to < 0) return list
  if (from >= list.length || to >= list.length) return list
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

export const allocationReducer = (
  state: AllocationState,
  action: AllocationAction
): AllocationState => {
  const update = (
    transactionType: string,
    change: (tab: AllocationTab) => AllocationTab
  ) =>
    state.map(tab =>
      tab.transactionType === transactionType ? change(tab) : tab
    )

  switch (action.type) {
    case 'reset':
      return initialAllocations(action.template)

    case 'add': {
      const { code, kind } = action.transactionType
      if (state.some(tab => tab.transactionType === code)) return state
      const defaultTab = initialAllocations(action.template)[0]
      return [
        ...state,
        kind === 'payment'
          ? { ...defaultTab, transactionType: code }
          : {
              kind: 'credit',
              transactionType: code,
              strategy: 'RULE_BASED',
              order: codes(action.template.creditAllocationAllocationTypes),
            },
      ]
    }

    case 'remove':
      return action.transactionType === DEFAULT_TRANSACTION_TYPE
        ? state
        : state.filter(tab => tab.transactionType !== action.transactionType)

    case 'move':
      return update(action.transactionType, tab => ({
        ...tab,
        order: moveItem(tab.order, action.from, action.to),
      }))

    case 'setFutureRule':
      return update(action.transactionType, tab =>
        tab.kind === 'payment'
          ? { ...tab, futureInstallmentRule: action.rule }
          : tab
      )

    case 'setCreditStrategy':
      return update(action.transactionType, tab =>
        tab.kind === 'credit' ? { ...tab, strategy: action.strategy } : tab
      )
  }
}

/** `paymentAllocation` and `creditAllocation` as Fineract takes them. */
export const toAllocationPayload = (
  state: AllocationState
): AllocationPayload => ({
  paymentAllocation: state.flatMap(tab =>
    tab.kind === 'payment'
      ? [
          {
            transactionType: tab.transactionType,
            paymentAllocationOrder: tab.order.map((rule, index) => ({
              paymentAllocationRule: rule,
              order: index + 1,
            })),
            futureInstallmentAllocationRule: tab.futureInstallmentRule,
          },
        ]
      : []
  ),
  creditAllocation: state.flatMap(tab =>
    tab.kind === 'credit'
      ? [
          tab.strategy === 'PRINCIPAL_ONLY'
            ? // Fineract refuses an order with "Principal only"
              {
                transactionType: tab.transactionType,
                creditAllocationStrategy: tab.strategy,
              }
            : {
                transactionType: tab.transactionType,
                creditAllocationStrategy: tab.strategy,
                creditAllocationOrder: tab.order.map((rule, index) => ({
                  creditAllocationRule: rule,
                  order: index + 1,
                })),
              },
        ]
      : []
  ),
})

export type DueType = 'pastDue' | 'due' | 'inAdvance'

/** The part of an installment a payment rule pays: PAST_DUE_FEE is past due. */
export const dueTypeOf = (rule: string): DueType | null => {
  if (rule.startsWith('PAST_DUE_')) return 'pastDue'
  if (rule.startsWith('DUE_')) return 'due'
  if (rule.startsWith('IN_ADVANCE_')) return 'inAdvance'
  return null
}

const DUE_TYPE_GROUP_SIZE = 4

/**
 * Whether the rules keep each due type together. A port of Fineract's
 * `AdvancedPaymentAllocationsValidator.checkGroupingOfAllocationRules`, which
 * refuses Horizontal processing once a due type starts before another due
 * type's 4 rules are complete.
 */
export const mixesDueTypes = (order: string[]): boolean => {
  const seen: Record<DueType, number> = { pastDue: 0, due: 0, inAdvance: 0 }
  for (const rule of order) {
    const dueType = dueTypeOf(rule)
    if (!dueType) continue
    seen[dueType] += 1
    const others = (Object.keys(seen) as DueType[]).filter(t => t !== dueType)
    if (others.some(t => seen[t] > 0 && seen[t] < DUE_TYPE_GROUP_SIZE)) {
      return true
    }
  }
  return false
}

export type AllocationProblem =
  | { kind: 'missingDefault' }
  | { kind: 'duplicateType'; transactionType: string }
  | {
      kind: 'ruleCount'
      transactionType: string
      expected: number
      actual: number
    }
  | { kind: 'missingFutureRule'; transactionType: string }
  | { kind: 'mixedDueTypes'; transactionType: string }

/**
 * What Fineract would refuse, found before submitting. `processingType` is
 * the product's loan schedule processing type; Fineract takes a missing one
 * as HORIZONTAL, and so does this check.
 */
export const allocationProblems = (
  state: AllocationState,
  processingType?: string
): AllocationProblem[] => {
  const problems: AllocationProblem[] = []
  if (!state.some(tab => tab.transactionType === DEFAULT_TRANSACTION_TYPE)) {
    problems.push({ kind: 'missingDefault' })
  }
  const seen = new Set<string>()
  const horizontal = (processingType ?? 'HORIZONTAL') === 'HORIZONTAL'

  for (const tab of state) {
    const { transactionType } = tab
    if (seen.has(transactionType)) {
      problems.push({ kind: 'duplicateType', transactionType })
    }
    seen.add(transactionType)

    if (tab.kind === 'payment') {
      const actual = new Set(tab.order).size
      if (actual !== PAYMENT_RULE_COUNT || tab.order.length !== actual) {
        problems.push({
          kind: 'ruleCount',
          transactionType,
          expected: PAYMENT_RULE_COUNT,
          actual: tab.order.length,
        })
      }
      if (!tab.futureInstallmentRule) {
        problems.push({ kind: 'missingFutureRule', transactionType })
      }
      if (horizontal && mixesDueTypes(tab.order)) {
        problems.push({ kind: 'mixedDueTypes', transactionType })
      }
    } else if (tab.strategy === 'RULE_BASED') {
      const actual = new Set(tab.order).size
      if (actual !== CREDIT_RULE_COUNT || tab.order.length !== actual) {
        problems.push({
          kind: 'ruleCount',
          transactionType,
          expected: CREDIT_RULE_COUNT,
          actual: tab.order.length,
        })
      }
    }
  }
  return problems
}

/**
 * The product to submit. Allocations go only with the advanced payment
 * allocation strategy, the one Fineract accepts them with; any other strategy
 * also loses the processing type, which Fineract ties to that strategy.
 */
export const withAllocations = (
  formData: PostLoanProductsRequest,
  state: AllocationState
): PostLoanProductsRequest => {
  const {
    paymentAllocation: _payment,
    creditAllocation: _credit,
    ...rest
  } = formData
  if (isAdvancedStrategy(formData.transactionProcessingStrategyCode)) {
    return { ...rest, ...toAllocationPayload(state) }
  }
  const { loanScheduleProcessingType: _processingType, ...plain } = rest
  return plain
}
