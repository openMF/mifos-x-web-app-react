/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import en from '@/locales/en-US/products.json'
import es from '@/locales/es-ES/products.json'
import fr from '@/locales/fr-FR/products.json'
import it_ from '@/locales/it-IT/products.json'
// The option lists a Fineract sandbox sends with the working capital product template
import template from './fixtures/workingCapitalProductTemplateOptions.json'
import { PRODUCT_TYPES } from '../../productType'
import { WORKING_CAPITAL_ACCOUNTS } from '../workingCapitalAccounting'

/** Every key path that holds text, e.g. "view.fields.fund". */
function keys(value: unknown, prefix = ''): string[] {
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, child]) =>
      keys(child, prefix ? `${prefix}.${key}` : key)
    )
  }
  return [prefix]
}

const lookup = (catalogue: unknown, path: string) =>
  path
    .split('.')
    .reduce<unknown>(
      (node, key) => (node as Record<string, unknown>)?.[key],
      catalogue
    )

/** {{placeholders}} a translation has to keep. */
const placeholders = (catalogue: unknown, path: string) =>
  String(lookup(catalogue, path))
    .match(/{{\w+}}/g)
    ?.sort() ?? []

const codes = (options: { code: string }[]) => options.map(o => o.code)

describe('working capital product translations', () => {
  const english = en.workingCapitalProducts
  const englishKeys = keys(english).sort()

  it.each([
    ['es-ES', es],
    ['fr-FR', fr],
    ['it-IT', it_],
  ])(
    '%s has exactly the English keys and placeholders',
    (_locale, catalogue) => {
      expect(keys(catalogue.workingCapitalProducts).sort()).toEqual(englishKeys)
      for (const key of englishKeys) {
        expect(
          placeholders(catalogue.workingCapitalProducts, key),
          key
        ).toEqual(placeholders(english, key))
      }
      for (const { label } of WORKING_CAPITAL_ACCOUNTS) {
        expect(
          catalogue.loanProductAccounting.fields[label],
          label
        ).toBeTruthy()
      }
    }
  )

  it('names both product types', () => {
    expect(Object.keys(english.productType.options)).toEqual([...PRODUCT_TYPES])
  })

  it('names every option the Fineract template sends', () => {
    const named = (group: keyof typeof english.options) =>
      Object.keys(english.options[group])
    expect(named('strategies')).toEqual(
      expect.arrayContaining(
        codes(template.paymentAmountCalculationStrategyOptions)
      )
    )
    expect(named('amortizationTypes')).toEqual(
      expect.arrayContaining(codes(template.amortizationTypeOptions))
    )
    expect(named('frequencyTypes')).toEqual(
      expect.arrayContaining(codes(template.periodFrequencyTypeOptions))
    )
    expect(named('startTypes')).toEqual(
      expect.arrayContaining([
        ...codes(template.delinquencyStartTypeOptions),
        ...codes(template.breachStartTypeOptions),
      ])
    )
    expect(Object.keys(english.view.accounting.rules)).toEqual(
      template.accountingRuleOptions.map(option => option.id)
    )
  })
})
