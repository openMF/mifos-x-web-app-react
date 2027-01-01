/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type products from '@/locales/en-US/products.json'
import type { FormKey } from '../config/formState'
import type { RecalculationOptionSource } from '../config/interestRecalculation'
import type { StepId } from '../config/steps'

/**
 * Translation keys of the wizard's text, typed as unions of the real keys so
 * the typed `t` accepts them. Field and option keys come from the config at
 * run time; the locale test checks each one has a translation.
 */

type WizardCatalogue = (typeof products)['loanProductTemplates']['wizard']
type Options = WizardCatalogue['options']

const PREFIX = 'loanProductTemplates.wizard'

export type StepTitleKey = `${typeof PREFIX}.steps.${StepId}`

export type FieldLabelKey =
  `${typeof PREFIX}.fields.${keyof WizardCatalogue['fields']}`

export type OptionLabelKey = {
  [Field in keyof Options]: `${typeof PREFIX}.options.${Field}.${keyof Options[Field] & string}`
}[keyof Options]

type RecalculationOptions = WizardCatalogue['recalculationOptions']

export type RecalculationOptionKey = {
  [Source in keyof RecalculationOptions]: `${typeof PREFIX}.recalculationOptions.${Source}.${keyof RecalculationOptions[Source] & string}`
}[keyof RecalculationOptions]

export const stepTitleKey = (step: StepId): StepTitleKey =>
  `${PREFIX}.steps.${step}`

export const fieldLabelKey = (key: FormKey) =>
  `${PREFIX}.fields.${key}` as FieldLabelKey

export const optionLabelKey = (key: FormKey, value: string | number) =>
  `${PREFIX}.options.${key}.${value}` as OptionLabelKey

export const recalculationOptionKey = (
  source: RecalculationOptionSource,
  id: string | number
) => `${PREFIX}.recalculationOptions.${source}.${id}` as RecalculationOptionKey
