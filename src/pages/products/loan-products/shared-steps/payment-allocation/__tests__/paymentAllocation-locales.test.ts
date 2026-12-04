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
// The allocation options a Fineract sandbox sends with the loan product template
import template from '../../../__tests__/fixtures/loanProductTemplate.json'
import {
  CREDIT_RULE_CODES,
  CREDIT_STRATEGY_CODES,
  FUTURE_RULE_CODES,
  PAYMENT_RULE_CODES,
  TRANSACTION_TYPE_CODES,
} from '../allocationLabels'

/** Every key path that holds text, e.g. "problems.ruleCount". */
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

describe('payment allocation translations', () => {
  const english = en.loanProductPaymentAllocation
  const englishKeys = keys(english).sort()

  it.each([
    ['es-ES', es.loanProductPaymentAllocation],
    ['fr-FR', fr.loanProductPaymentAllocation],
    ['it-IT', it_.loanProductPaymentAllocation],
  ])(
    '%s has exactly the English keys and placeholders',
    (_locale, catalogue) => {
      expect(keys(catalogue).sort()).toEqual(englishKeys)
      for (const key of englishKeys) {
        expect(placeholders(catalogue, key), key).toEqual(
          placeholders(english, key)
        )
      }
    }
  )

  it('names every code the step knows', () => {
    const groups = [
      ['rules', PAYMENT_RULE_CODES],
      ['transactionTypes', TRANSACTION_TYPE_CODES],
      ['futureRules', FUTURE_RULE_CODES],
      ['creditRules', CREDIT_RULE_CODES],
      ['strategies', CREDIT_STRATEGY_CODES],
    ] as const
    for (const [group, list] of groups) {
      expect(Object.keys(english[group]).sort()).toEqual([...list].sort())
    }
  })

  it('knows every code the Fineract template sends', () => {
    expect(PAYMENT_RULE_CODES).toEqual(
      codes(template.advancedPaymentAllocationTypes)
    )
    expect(TRANSACTION_TYPE_CODES).toEqual([
      ...codes(template.advancedPaymentAllocationTransactionTypes),
      ...codes(template.creditAllocationTransactionTypes),
    ])
    expect(FUTURE_RULE_CODES).toEqual(
      codes(template.advancedPaymentAllocationFutureInstallmentAllocationRules)
    )
    expect(CREDIT_RULE_CODES).toEqual(
      codes(template.creditAllocationAllocationTypes)
    )
    expect(CREDIT_STRATEGY_CODES).toEqual(
      codes(template.creditAllocationStrategyOptions)
    )
  })
})
