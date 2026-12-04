/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type {
  EnumOptionData,
  GetLoanProductsTemplateResponse,
  PostLoanProductsRequest,
} from '@/fineract-api'

/**
 * How the loan schedule type, the repayment strategy and the schedule
 * processing type depend on each other. Fineract refuses a Progressive
 * schedule without the advanced payment allocation strategy, that strategy
 * without a Progressive schedule, and Vertical processing without it.
 */

export const ADVANCED_PAYMENT_ALLOCATION_STRATEGY =
  'advanced-payment-allocation-strategy'
export const PROGRESSIVE_SCHEDULE = 'PROGRESSIVE'
export const HORIZONTAL_PROCESSING = 'HORIZONTAL'

export const isAdvancedStrategy = (code?: string | null) =>
  code === ADVANCED_PAYMENT_ALLOCATION_STRATEGY

/**
 * The schedule type and processing type the template suggests. Fineract sends
 * both, but the generated client leaves them out of the template type.
 */
export const templateScheduleDefaults = (
  template: GetLoanProductsTemplateResponse
) => {
  const defaults = template as GetLoanProductsTemplateResponse & {
    loanScheduleType?: EnumOptionData
    loanScheduleProcessingType?: EnumOptionData
  }
  return {
    scheduleType: defaults.loanScheduleType?.code,
    processingType: defaults.loanScheduleProcessingType?.code,
  }
}

interface StrategyOption {
  code?: string
}

/**
 * The repayment strategies a schedule type allows: only the advanced payment
 * allocation strategy for Progressive, every other one otherwise.
 */
export const strategyOptionsFor = <T extends StrategyOption>(
  scheduleType: string | undefined,
  options: Iterable<T> | undefined
): T[] =>
  Array.from(options ?? []).filter(
    option =>
      isAdvancedStrategy(option.code) ===
      (scheduleType === PROGRESSIVE_SCHEDULE)
  )

/**
 * Sets the repayment strategy. The processing type only exists with the
 * advanced strategy: it is kept (or set to `defaultProcessingType`) then, and
 * removed otherwise.
 */
export const withStrategy = <T extends PostLoanProductsRequest>(
  formData: T,
  strategy: string | undefined,
  defaultProcessingType: string = HORIZONTAL_PROCESSING
): T => {
  const { loanScheduleProcessingType, ...rest } = formData
  return isAdvancedStrategy(strategy)
    ? ({
        ...rest,
        transactionProcessingStrategyCode: strategy,
        loanScheduleProcessingType:
          loanScheduleProcessingType ?? defaultProcessingType,
      } as T)
    : ({ ...rest, transactionProcessingStrategyCode: strategy } as T)
}

/**
 * Sets the loan schedule type and keeps the strategy valid for it, as the
 * Angular web app does: Progressive selects the advanced strategy, and
 * Cumulative drops it (leaving any other strategy as it was).
 */
export const withScheduleType = <T extends PostLoanProductsRequest>(
  formData: T,
  scheduleType: string,
  options: Iterable<StrategyOption> | undefined,
  defaultProcessingType?: string
): T => {
  const allowed = strategyOptionsFor(scheduleType, options)
  const current = formData.transactionProcessingStrategyCode
  const strategy = allowed.some(option => option.code === current)
    ? current
    : scheduleType === PROGRESSIVE_SCHEDULE
      ? allowed[0]?.code
      : undefined
  return withStrategy(
    { ...formData, loanScheduleType: scheduleType },
    strategy,
    defaultProcessingType
  )
}
