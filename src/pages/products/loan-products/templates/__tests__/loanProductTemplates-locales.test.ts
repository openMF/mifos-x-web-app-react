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
import {
  cardTextKey,
  PRODUCT_CARDS,
  TEMPLATE_CATEGORIES,
} from '../config/productCards'
import { TEMPLATE_STEPS } from '../config/steps'
import {
  ON_DAY,
  RECALCULATION_OPTION_SOURCES,
} from '../config/interestRecalculation'
import {
  fieldLabelKey,
  optionLabelKey,
  recalculationOptionKey,
  stepTitleKey,
} from '../wizard/wizardText'
// tenant2's interest recalculation options
import recalculationOptions from './fixtures/interestRecalculationOptions.json'

/** Every key path that holds text, e.g. "landing.title". */
function keys(value: unknown, prefix = ''): string[] {
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, child]) =>
      keys(child, prefix ? `${prefix}.${key}` : key)
    )
  }
  return [prefix]
}

function lookup(catalogue: unknown, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>(
      (node, key) => (node as Record<string, unknown>)?.[key],
      catalogue
    )
}

/** {{placeholders}} a translation has to keep. */
const placeholders = (catalogue: unknown, path: string) =>
  String(lookup(catalogue, path))
    .match(/{{\w+}}/g)
    ?.sort() ?? []

describe('loan product template translations', () => {
  const english = en.loanProductTemplates
  const englishKeys = keys(english).sort()

  it.each([
    ['es-ES', es.loanProductTemplates],
    ['fr-FR', fr.loanProductTemplates],
    ['it-IT', it_.loanProductTemplates],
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

  it('names and describes every card', () => {
    for (const card of PRODUCT_CARDS) {
      for (const part of ['name', 'description'] as const) {
        const text = lookup(en, cardTextKey(card.id, part))
        expect(typeof text, cardTextKey(card.id, part)).toBe('string')
        expect(text).not.toBe('')
      }
    }
  })

  it('labels every category', () => {
    for (const category of TEMPLATE_CATEGORIES) {
      expect(english.categories[category]).toBeTruthy()
    }
  })

  it('titles every wizard step', () => {
    for (const step of TEMPLATE_STEPS) {
      expect(lookup(en, stepTitleKey(step.id)), step.id).toBeTruthy()
    }
  })

  it('labels every wizard field and every listed option', () => {
    for (const field of TEMPLATE_STEPS.flatMap(step => step.fields)) {
      expect(lookup(en, fieldLabelKey(field.key)), field.key).toBeTruthy()
      // Day numbers are shown as they are
      if (
        field.key.endsWith('RepaymentDayOfMonth') ||
        field.key.endsWith('OnDayType')
      ) {
        continue
      }
      for (const value of field.options ?? []) {
        const key = optionLabelKey(field.key, value)
        expect(lookup(en, key), key).toBeTruthy()
      }
    }
  })
  // Fineract's ids; a later one reads as the template names it
  it('names every interest recalculation option Fineract lists, and "on day"', () => {
    for (const source of RECALCULATION_OPTION_SOURCES) {
      const ids = recalculationOptions[source].map(option => option.id)
      for (const id of source === 'interestRecalculationNthDayTypeOptions'
        ? [...ids, ON_DAY]
        : ids) {
        const key = recalculationOptionKey(source, id)
        expect(lookup(en, key), key).toBeTruthy()
      }
    }
  })
  // Fineract's DaysInYearCustomStrategyType; a later one reads as the
  // template names it
  it.each(['FULL_LEAP_YEAR', 'FEB_29_PERIOD_ONLY'])(
    'names the custom days in year strategy %s',
    strategy => {
      const key = optionLabelKey('daysInYearCustomStrategy', strategy)
      expect(lookup(en, key), key).toBeTruthy()
    }
  )
})
