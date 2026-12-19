/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  INTEREST_RECALCULATION_FIELDS,
  type FormKey,
  type FormState,
} from './formState'
import { isProgressive } from './scheduleType'
import { TEMPLATE_STEPS, type TemplateField } from './steps'

/**
 * Interest recalculation, as the Angular wizard ports it from Classic's
 * Settings step: which of its fields show, what they offer, where they start,
 * and what Fineract refuses.
 */

/** The Fineract template lists the recalculation selects offer. */
export const RECALCULATION_OPTION_SOURCES = [
  'preClosureInterestCalculationStrategyOptions',
  'rescheduleStrategyTypeOptions',
  'interestRecalculationCompoundingTypeOptions',
  'interestRecalculationFrequencyTypeOptions',
  'interestRecalculationNthDayTypeOptions',
  'interestRecalculationDayOfWeekTypeOptions',
] as const

export type RecalculationOptionSource =
  (typeof RECALCULATION_OPTION_SOURCES)[number]

export interface RecalculationOption {
  id: number
  /** The template's name for it. */
  name: string
}

export type RecalculationOptions = Readonly<
  Record<RecalculationOptionSource, readonly RecalculationOption[]>
>

/** Recalculation frequency ids (Fineract's RecalculationFrequencyType). */
const SAME_AS_REPAYMENT = 1
const DAILY = 2
const WEEKLY = 3
const MONTHLY = 4
/** Compounding method id of "None". */
const NO_COMPOUNDING = 0
/** The "on day" choice Classic adds to the nth day lists (NthDayType.ONDAY). */
export const ON_DAY = -2
/** Interest calculation period id of "Daily". */
const DAILY_INTEREST_PERIOD = 0
/** The last reschedule strategy a Cumulative schedule takes. */
const LAST_CUMULATIVE_RESCHEDULE_STRATEGY = 3

/** The repayment frequency each recalculation frequency must match. */
const REPAYMENT_FREQUENCY_OF: Readonly<Record<number, number>> = {
  [DAILY]: 0,
  [WEEKLY]: 1,
  [MONTHLY]: 2,
}

export const isRecalculationSource = (
  source: string | undefined
): source is RecalculationOptionSource =>
  RECALCULATION_OPTION_SOURCES.includes(source as RecalculationOptionSource)

/**
 * The template's recalculation lists, as ids and names. The generated client
 * types some as sets and leaves others out; Fineract sends arrays of
 * `{ id, value }`.
 */
const optionsIn = (
  template: object,
  source: RecalculationOptionSource
): RecalculationOption[] =>
  Array.from(
    ((template as Record<string, unknown>)[source] ?? []) as Iterable<{
      id?: number
      value?: string
    }>
  ).flatMap(option =>
    typeof option.id === 'number'
      ? [{ id: option.id, name: option.value ?? String(option.id) }]
      : []
  )

export const recalculationOptions = (
  template: object
): RecalculationOptions => ({
  preClosureInterestCalculationStrategyOptions: optionsIn(
    template,
    'preClosureInterestCalculationStrategyOptions'
  ),
  rescheduleStrategyTypeOptions: optionsIn(
    template,
    'rescheduleStrategyTypeOptions'
  ),
  interestRecalculationCompoundingTypeOptions: optionsIn(
    template,
    'interestRecalculationCompoundingTypeOptions'
  ),
  interestRecalculationFrequencyTypeOptions: optionsIn(
    template,
    'interestRecalculationFrequencyTypeOptions'
  ),
  interestRecalculationNthDayTypeOptions: optionsIn(
    template,
    'interestRecalculationNthDayTypeOptions'
  ),
  interestRecalculationDayOfWeekTypeOptions: optionsIn(
    template,
    'interestRecalculationDayOfWeekTypeOptions'
  ),
})

type ScheduleDetail = 'interval' | 'nthDay' | 'dayOfWeek' | 'onDay'

const COMPOUNDING_DETAILS: Partial<Record<FormKey, ScheduleDetail>> = {
  recalculationCompoundingFrequencyInterval: 'interval',
  recalculationCompoundingFrequencyNthDayType: 'nthDay',
  recalculationCompoundingFrequencyDayOfWeekType: 'dayOfWeek',
  recalculationCompoundingFrequencyOnDayType: 'onDay',
}

const REST_DETAILS: Partial<Record<FormKey, ScheduleDetail>> = {
  recalculationRestFrequencyInterval: 'interval',
  recalculationRestFrequencyNthDayType: 'nthDay',
  recalculationRestFrequencyDayOfWeekType: 'dayOfWeek',
  recalculationRestFrequencyOnDayType: 'onDay',
}

/** Whether a frequency's detail field applies to it, as Classic decides. */
const detailShows = (
  detail: ScheduleDetail,
  frequency: number,
  nthDay: number
) => {
  switch (detail) {
    case 'interval':
      return frequency !== SAME_AS_REPAYMENT
    case 'nthDay':
      return frequency === MONTHLY
    case 'dayOfWeek':
      return (
        (frequency === MONTHLY && nthDay !== ON_DAY) || frequency === WEEKLY
      )
    case 'onDay':
      return frequency === MONTHLY && nthDay === ON_DAY
  }
}

const compounds = (form: FormState) =>
  Number(form.interestRecalculationCompoundingMethod) !== NO_COMPOUNDING

export const isRecalculationField = (key: FormKey) =>
  (INTEREST_RECALCULATION_FIELDS as readonly FormKey[]).includes(key)

/**
 * Whether a recalculation field shows, ported from the Angular wizard's
 * `isInterestRecalculationVisible` (Classic's nested blocks): none while
 * recalculation is off; compounding details only while something compounds;
 * a frequency's interval unless it is "Same as repayment period", its nth day
 * for monthly, its weekday for weekly or a monthly nth day, its day of month
 * for "on day". Values compare as numbers, as Angular compares them.
 */
export const recalculationFieldShows = (key: FormKey, form: FormState) => {
  if (!form.isInterestRecalculationEnabled) return false
  if (key === 'disallowInterestCalculationOnPastDue') {
    return isProgressive(form.loanScheduleType)
  }
  if (key === 'recalculationCompoundingFrequencyType') return compounds(form)
  const compoundingDetail = COMPOUNDING_DETAILS[key]
  if (compoundingDetail) {
    return (
      compounds(form) &&
      detailShows(
        compoundingDetail,
        Number(form.recalculationCompoundingFrequencyType),
        Number(form.recalculationCompoundingFrequencyNthDayType)
      )
    )
  }
  const restDetail = REST_DETAILS[key]
  if (restDetail) {
    return detailShows(
      restDetail,
      Number(form.recalculationRestFrequencyType),
      Number(form.recalculationRestFrequencyNthDayType)
    )
  }
  return true
}

/**
 * A recalculation select's option ids. The reschedule strategies follow the
 * schedule type, as Classic's `setRescheduleStrategies` filters them, since
 * Fineract takes only "Adjust last, unpaid period" with Progressive and every
 * other strategy only with Cumulative; the nth day lists end with "on day".
 * Other fields keep their listed options.
 */
export const recalculationChoices = (
  field: TemplateField,
  form: FormState,
  options: RecalculationOptions
): readonly (string | number)[] => {
  const source = field.optionsFrom
  if (!isRecalculationSource(source)) return field.options ?? []
  const ids = options[source].map(option => option.id)
  switch (source) {
    case 'rescheduleStrategyTypeOptions':
      return ids.filter(id =>
        isProgressive(form.loanScheduleType)
          ? id > LAST_CUMULATIVE_RESCHEDULE_STRATEGY
          : id <= LAST_CUMULATIVE_RESCHEDULE_STRATEGY
      )
    case 'interestRecalculationNthDayTypeOptions':
      return [...ids, ON_DAY]
    default:
      return ids
  }
}

/** The recalculation selects, in the order Angular seeds them. */
const RECALCULATION_SELECTS = TEMPLATE_STEPS.flatMap(step => step.fields)
  .filter(field => field.type === 'select' && isRecalculationField(field.key))
  .sort(
    (a, b) =>
      INTEREST_RECALCULATION_FIELDS.indexOf(
        a.key as (typeof INTEREST_RECALCULATION_FIELDS)[number]
      ) -
      INTEREST_RECALCULATION_FIELDS.indexOf(
        b.key as (typeof INTEREST_RECALCULATION_FIELDS)[number]
      )
  )

const isBlank = (value: unknown) =>
  value === null || value === undefined || value === ''

/**
 * Fills each shown, empty recalculation select with its first option, as the
 * Angular wizard's `seedInterestRecalculationDefaults` does (Classic creates
 * each control with its first option). One pass in Angular's order, so a
 * value it fills can show the next field: turning recalculation on gives a
 * complete setup Fineract takes.
 */
export const withRecalculationDefaults = (
  form: FormState,
  options: RecalculationOptions
): FormState => {
  if (!form.isInterestRecalculationEnabled) return form
  let next = form
  for (const field of RECALCULATION_SELECTS) {
    if (
      !isBlank(next[field.key]) ||
      !recalculationFieldShows(field.key, next)
    ) {
      continue
    }
    const first = recalculationChoices(field, next, options)[0]
    if (first !== undefined) next = { ...next, [field.key]: first }
  }
  return next
}

/**
 * Moves the reschedule strategy to one the new schedule type takes, as the
 * Angular wizard does on a schedule type change.
 */
export const withAllowedRescheduleStrategy = (
  form: FormState,
  options: RecalculationOptions
): FormState => {
  if (!form.isInterestRecalculationEnabled) return form
  const field = RECALCULATION_SELECTS.find(
    candidate => candidate.key === 'rescheduleStrategyMethod'
  )
  if (!field) return form
  const choices = recalculationChoices(field, form, options)
  return choices.length > 0 &&
    !choices.includes(Number(form.rescheduleStrategyMethod))
    ? { ...form, rescheduleStrategyMethod: choices[0] }
    : form
}

export type RecalculationError =
  | 'recalculationWithEqualAmortization'
  | 'recalculationPeriod'
  | 'compoundingFrequency'
  | 'compoundingInterval'

/**
 * What Fineract refuses about interest recalculation that the Angular wizard
 * lets through (LoanProductDataValidator): recalculation with equal
 * amortization; recalculation unless interest is daily or calculated for the
 * exact days of a partial period; a compounding frequency that is not the
 * repayment frequency; a compounding interval that is not a multiple of
 * "repaid every".
 */
export const recalculationError = (
  key: FormKey,
  form: FormState
): RecalculationError | null => {
  switch (key) {
    case 'isInterestRecalculationEnabled':
      if (!form.isInterestRecalculationEnabled) return null
      if (form.isEqualAmortization) return 'recalculationWithEqualAmortization'
      return Number(form.interestCalculationPeriodType) !==
        DAILY_INTEREST_PERIOD && !form.allowPartialPeriodInterestCalculation
        ? 'recalculationPeriod'
        : null
    case 'recalculationCompoundingFrequencyType': {
      const frequency = Number(form.recalculationCompoundingFrequencyType)
      if (
        !recalculationFieldShows(key, form) ||
        frequency === SAME_AS_REPAYMENT
      ) {
        return null
      }
      return REPAYMENT_FREQUENCY_OF[frequency] ===
        Number(form.repaymentFrequencyType)
        ? null
        : 'compoundingFrequency'
    }
    case 'recalculationCompoundingFrequencyInterval': {
      const every = Number(form.repaymentEvery)
      return recalculationFieldShows(key, form) &&
        every > 0 &&
        Number(form.recalculationCompoundingFrequencyInterval) % every !== 0
        ? 'compoundingInterval'
        : null
    }
    default:
      return null
  }
}
