/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { Breach, BreachPayload } from './breachesApi'

/** The form as typed; numbers stay text until they are sent */
export type BreachFormState = {
  name: string
  breachFrequency: string
  /** DAYS, WEEKS, MONTHS or YEARS */
  breachFrequencyType: string
  /** PERCENTAGE or FLAT */
  breachAmountCalculationType: string
  breachAmount: string
}

/** Keys under breachConfigurations.errors */
export type BreachFieldError =
  | 'required'
  | 'nameTooLong'
  | 'wholeNumber'
  | 'amount'

export type BreachFormErrors = Partial<
  Record<keyof BreachFormState, BreachFieldError>
>

/** Fineract's limits: the name column and a Java int */
export const NAME_MAX_LENGTH = 100
const FREQUENCY_MAX = 2147483647

/** Up to 13 digits and 6 decimals, like Angular's amountValueValidator */
const AMOUNT = /^\d{1,13}(\.\d{1,6})?$/
export const AMOUNT_MIN = 0.01

export const emptyBreachForm: BreachFormState = {
  name: '',
  breachFrequency: '',
  breachFrequencyType: '',
  breachAmountCalculationType: '',
  breachAmount: '',
}

export const formFromBreach = (breach: Breach): BreachFormState => ({
  name: breach.name ?? '',
  breachFrequency: breach.breachFrequency?.toString() ?? '',
  breachFrequencyType: breach.breachFrequencyType?.code ?? '',
  breachAmountCalculationType: breach.breachAmountCalculationType?.code ?? '',
  breachAmount: breach.breachAmount?.toString() ?? '',
})

export const validateBreach = (form: BreachFormState): BreachFormErrors => {
  const errors: BreachFormErrors = {}
  for (const key of Object.keys(form) as (keyof BreachFormState)[])
    if (!form[key].trim()) errors[key] = 'required'

  if (form.name.trim().length > NAME_MAX_LENGTH) errors.name = 'nameTooLong'

  const frequency = form.breachFrequency.trim()
  if (
    frequency &&
    !(
      /^\d+$/.test(frequency) &&
      Number(frequency) >= 1 &&
      Number(frequency) <= FREQUENCY_MAX
    )
  )
    errors.breachFrequency = 'wholeNumber'

  const amount = form.breachAmount.trim()
  if (amount && !(AMOUNT.test(amount) && Number(amount) >= AMOUNT_MIN))
    errors.breachAmount = 'amount'

  return errors
}

/** Every field, on an edit too: Fineract validates them all each time */
export const breachPayload = (form: BreachFormState): BreachPayload => ({
  name: form.name.trim(),
  breachFrequency: Number(form.breachFrequency),
  breachFrequencyType: form.breachFrequencyType,
  breachAmountCalculationType: form.breachAmountCalculationType,
  breachAmount: Number(form.breachAmount),
})
