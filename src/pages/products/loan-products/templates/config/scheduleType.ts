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
  isAdvancedStrategy,
} from '../../loanScheduleRules'
import type { FormState, FormValue } from './formState'

/**
 * How the schedule type and the repayment strategy go together. The form
 * holds the schedule type as Angular's wizard does ('Progressive',
 * 'Cumulative'); Fineract takes only the advanced payment allocation strategy
 * with a Progressive schedule, and only the other strategies otherwise.
 */

/** Whether a schedule type value is Progressive, as display value or code. */
export const isProgressive = (scheduleType: unknown) =>
  typeof scheduleType === 'string' &&
  scheduleType.toUpperCase() === PROGRESSIVE_SCHEDULE

/** Whether the form's strategy is the advanced payment allocation one. */
export const usesAdvancedStrategy = (form: FormState) =>
  typeof form.transactionProcessingStrategyCode === 'string' &&
  isAdvancedStrategy(form.transactionProcessingStrategyCode)

/**
 * The strategies a schedule type offers, as Angular's
 * `getTransactionProcessingStrategyOptions` gives them: the Fineract
 * template's, with the advanced one added when the template lacks it.
 */
export const strategyChoices = (
  scheduleType: FormValue,
  templateStrategies: readonly string[]
) => {
  const strategies = templateStrategies.includes(
    ADVANCED_PAYMENT_ALLOCATION_STRATEGY
  )
    ? templateStrategies
    : [...templateStrategies, ADVANCED_PAYMENT_ALLOCATION_STRATEGY]
  return strategies.filter(
    code => isAdvancedStrategy(code) === isProgressive(scheduleType)
  )
}

/** The form's processing type as the code Fineract and the allocations use. */
export const processingTypeCode = (form: FormState) =>
  String(form.loanScheduleProcessingType).toUpperCase()
