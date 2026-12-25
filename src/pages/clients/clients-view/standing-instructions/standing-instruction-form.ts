/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { StandingInstructionCreationRequest } from '@/fineract-api'
import { inputToFineractDate } from '@/lib/date-utils'

/** Every value is held as the string its input uses; '' is not chosen */
export type StandingInstructionForm = {
  name: string
  transferType: string
  priority: string
  status: string
  fromAccountType: string
  fromAccountId: string
  destination: string
  toOfficeId: string
  toClientId: string
  toAccountType: string
  toAccountId: string
  instructionType: string
  amount: string
  validFrom: string
  validTill: string
  recurrenceType: string
  recurrenceInterval: string
  recurrenceFrequency: string
  recurrenceOnMonthDay: string
}

export type FieldName = keyof StandingInstructionForm

export type FieldError =
  | 'required'
  | 'positiveAmount'
  | 'wholeNumber'
  | 'dateRange'
  | 'endBeforeStart'

/** The client the money leaves, and the office it belongs to */
export type Owner = { officeId: string; clientId: string }

export type EnumOption = { id: number; code?: string; value?: string }
export type AccountOption = {
  id: number
  accountNo?: string
  productName?: string
}

/**
 * The parts of GET /standinginstructions/template the form reads. Typed here
 * because the generated type declares the lists as sets, while Fineract sends
 * arrays. A list is left out when the server has nothing to offer for it.
 */
export type StandingInstructionTemplate = {
  fromClient?: { displayName?: string; officeId?: number }
  transferTypeOptions?: EnumOption[]
  priorityOptions?: EnumOption[]
  statusOptions?: EnumOption[]
  fromAccountTypeOptions?: EnumOption[]
  fromAccountOptions?: AccountOption[]
  toOfficeOptions?: { id: number; name?: string }[]
  toClientOptions?: { id: number; displayName?: string }[]
  toAccountTypeOptions?: EnumOption[]
  toAccountOptions?: AccountOption[]
  instructionTypeOptions?: EnumOption[]
  recurrenceTypeOptions?: EnumOption[]
  recurrenceFrequencyOptions?: EnumOption[]
}

export const DESTINATION_OWN = '1'
export const DESTINATION_OTHER = '2'
const INSTRUCTION_FIXED = '1'
const RECURRENCE_PERIODIC = '1'
const FREQUENCY_MONTHS = '2'
const FREQUENCY_YEARS = '3'
const ACCOUNT_TYPE_SAVINGS = '2'

export const MIN_DATE = '2000-01-01'
export const MAX_DATE = '2100-01-01'

export const INITIAL_FORM: StandingInstructionForm = {
  name: '',
  transferType: '',
  priority: '',
  status: '',
  // The client menu opens the form on the savings accounts, as in Angular
  fromAccountType: ACCOUNT_TYPE_SAVINGS,
  fromAccountId: '',
  destination: '',
  toOfficeId: '',
  toClientId: '',
  toAccountType: '',
  toAccountId: '',
  instructionType: '',
  amount: '',
  validFrom: '',
  validTill: '',
  recurrenceType: '',
  recurrenceInterval: '',
  recurrenceFrequency: '',
  recurrenceOnMonthDay: '',
}

/**
 * The selections that stop making sense when a field changes. Loan and savings
 * accounts are numbered separately, so an account id must not survive a change
 * of account type.
 */
const DEPENDENTS: Partial<Record<FieldName, FieldName[]>> = {
  fromAccountType: ['fromAccountId'],
  fromAccountId: ['toAccountId'],
  toOfficeId: ['toClientId', 'toAccountId'],
  toClientId: ['toAccountId'],
  toAccountType: ['toAccountId'],
}

/**
 * Into a savings account Fineract takes only a fixed amount on a set period.
 * The template offers the other choices all the same.
 */
const SAVINGS_TARGET_ONLY = {
  instructionType: INSTRUCTION_FIXED,
  recurrenceType: RECURRENCE_PERIODIC,
}

export const allowedOptions = (
  field: keyof typeof SAVINGS_TARGET_ONLY,
  toAccountType: string,
  options: EnumOption[] = []
) =>
  toAccountType === ACCOUNT_TYPE_SAVINGS
    ? options.filter(option => String(option.id) === SAVINGS_TARGET_ONLY[field])
    : options

/** Whether the id in the address can be a client's */
export const isClientId = (value: string) => /^[1-9]\d*$/.test(value)

export const applyChange = (
  form: StandingInstructionForm,
  field: FieldName,
  value: string,
  own: Owner
): StandingInstructionForm => {
  if (form[field] === value) return form

  const next = { ...form, [field]: value }
  if (field === 'destination') {
    const isOwn = value === DESTINATION_OWN
    next.toOfficeId = isOwn ? own.officeId : ''
    next.toClientId = isOwn ? own.clientId : ''
    next.toAccountId = ''
  }
  if (field === 'toAccountType' && value === ACCOUNT_TYPE_SAVINGS) {
    for (const name of ['instructionType', 'recurrenceType'] as const) {
      if (next[name] !== SAVINGS_TARGET_ONLY[name]) next[name] = ''
    }
  }
  for (const dependent of DEPENDENTS[field] ?? []) next[dependent] = ''
  return next
}

const offers = (options: { id: number }[] | undefined, value: string) =>
  Boolean(options?.some(option => String(option.id) === value))

/**
 * Clears the selections the reloaded choices no longer include. Returns the
 * same object when nothing was cleared.
 */
export const dropMissingSelections = (
  form: StandingInstructionForm,
  template: StandingInstructionTemplate
): StandingInstructionForm => {
  const next = { ...form }
  const drop = (field: FieldName) => {
    next[field] = ''
    for (const dependent of DEPENDENTS[field] ?? []) next[dependent] = ''
  }

  // A missing type, office or client list means the server was not asked for
  // it, so only a list that leaves the value out clears these
  const parents = [
    ['fromAccountType', template.fromAccountTypeOptions],
    ['toOfficeId', template.toOfficeOptions],
    ['toClientId', template.toClientOptions],
    ['toAccountType', template.toAccountTypeOptions],
  ] as const
  for (const [field, options] of parents) {
    if (next[field] && options && !offers(options, next[field])) drop(field)
  }
  // Fineract leaves an account list out when there are no accounts
  if (
    next.fromAccountId &&
    !offers(template.fromAccountOptions, next.fromAccountId)
  ) {
    drop('fromAccountId')
  }
  if (
    next.toAccountId &&
    !offers(template.toAccountOptions, next.toAccountId)
  ) {
    drop('toAccountId')
  }

  const changed = (Object.keys(next) as FieldName[]).some(
    field => next[field] !== form[field]
  )
  return changed ? next : form
}

export const visibleFields = (form: StandingInstructionForm) => {
  const periodic = form.recurrenceType === RECURRENCE_PERIODIC
  return {
    amount: form.instructionType === INSTRUCTION_FIXED,
    interval: periodic,
    monthDay:
      periodic &&
      (form.recurrenceFrequency === FREQUENCY_MONTHS ||
        form.recurrenceFrequency === FREQUENCY_YEARS),
  }
}

/** Fields that are on the form and have to be filled in */
const requiredFields = (form: StandingInstructionForm): FieldName[] => {
  const shown = visibleFields(form)
  return [
    'name',
    'transferType',
    'priority',
    'status',
    'fromAccountType',
    'fromAccountId',
    'destination',
    'toOfficeId',
    'toClientId',
    'toAccountType',
    'toAccountId',
    'instructionType',
    ...(shown.amount ? (['amount'] as const) : []),
    'validFrom',
    'validTill',
    'recurrenceType',
    ...(shown.interval
      ? (['recurrenceInterval', 'recurrenceFrequency'] as const)
      : []),
    ...(shown.monthDay ? (['recurrenceOnMonthDay'] as const) : []),
  ]
}

export const validateForm = (
  form: StandingInstructionForm
): Partial<Record<FieldName, FieldError>> => {
  const errors: Partial<Record<FieldName, FieldError>> = {}
  const shown = visibleFields(form)

  for (const field of requiredFields(form)) {
    if (!form[field].trim()) errors[field] = 'required'
  }
  if (shown.amount && form.amount && !(Number(form.amount) > 0)) {
    errors.amount = 'positiveAmount'
  }
  if (
    shown.interval &&
    form.recurrenceInterval &&
    !/^[1-9]\d*$/.test(form.recurrenceInterval)
  ) {
    errors.recurrenceInterval = 'wholeNumber'
  }
  // yyyy-MM-dd strings sort in date order, as long as the year has four
  // digits. A date input lets a longer year be typed
  for (const field of ['validFrom', 'validTill'] as const) {
    const date = form[field]
    if (!date) continue
    if (date.length !== MIN_DATE.length || date < MIN_DATE || date > MAX_DATE) {
      errors[field] = 'dateRange'
    }
  }
  if (
    !errors.validTill &&
    form.validFrom &&
    form.validTill &&
    form.validTill < form.validFrom
  ) {
    errors.validTill = 'endBeforeStart'
  }
  return errors
}

const fineractDate = (value: string) => inputToFineractDate(value) ?? ''

/** The body of POST /standinginstructions; hidden fields are not sent */
export const buildRequest = (
  form: StandingInstructionForm,
  own: Owner
): StandingInstructionCreationRequest => {
  const shown = visibleFields(form)
  return {
    name: form.name.trim(),
    transferType: form.transferType,
    priority: form.priority,
    status: form.status,
    fromOfficeId: own.officeId,
    fromClientId: own.clientId,
    fromAccountType: form.fromAccountType,
    fromAccountId: form.fromAccountId,
    toOfficeId: form.toOfficeId,
    toClientId: form.toClientId,
    toAccountType: form.toAccountType,
    toAccountId: form.toAccountId,
    instructionType: form.instructionType,
    ...(shown.amount && { amount: form.amount }),
    validFrom: fineractDate(form.validFrom),
    validTill: fineractDate(form.validTill),
    recurrenceType: form.recurrenceType,
    ...(shown.interval && {
      recurrenceInterval: form.recurrenceInterval,
      recurrenceFrequency: form.recurrenceFrequency,
    }),
    ...(shown.monthDay && {
      // Only the day and the month. The year is ignored and a date input
      // accepts years that Date cannot hold, so a leap year stands in
      recurrenceOnMonthDay: fineractDate(
        `2000${form.recurrenceOnMonthDay.slice(-6)}`
      )
        .split(' ')
        .slice(0, 2)
        .join(' '),
    }),
    locale: 'en',
    dateFormat: 'dd MMMM yyyy',
    monthDayFormat: 'dd MMMM',
  }
}

/** The selections the server is asked about when it lists the choices */
export type TemplateQuery = Pick<
  StandingInstructionForm,
  | 'fromAccountType'
  | 'fromAccountId'
  | 'toOfficeId'
  | 'toClientId'
  | 'toAccountId'
  | 'toAccountType'
  | 'transferType'
>

const toNumber = (value: string) => (value ? Number(value) : undefined)

/**
 * The arguments of the generated template call: fromOfficeId, fromClientId,
 * fromAccountId, fromAccountType, toOfficeId, toClientId, toAccountId,
 * toAccountType, transferType
 */
export const templateParams = (form: TemplateQuery, clientId: string) =>
  [
    // Fineract takes the source office from the client
    undefined,
    // and fails with a server error on a client without an account type
    form.fromAccountType ? Number(clientId) : undefined,
    toNumber(form.fromAccountId),
    toNumber(form.fromAccountType),
    toNumber(form.toOfficeId),
    toNumber(form.toClientId),
    toNumber(form.toAccountId),
    toNumber(form.toAccountType),
    toNumber(form.transferType),
  ] as const
