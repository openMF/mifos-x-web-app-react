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

/** Every text by its key path, with the {{placeholders}} it holds */
const shape = (value: unknown, prefix = ''): Record<string, string[]> =>
  typeof value === 'string'
    ? { [prefix]: (value.match(/{{\w+}}/g) ?? []).sort() }
    : Object.assign(
        {},
        ...Object.entries(value as object).map(([key, child]) =>
          shape(child, `${prefix}.${key}`)
        )
      )

describe('breach configuration translations', () => {
  it.each([
    ['es-ES', es],
    ['fr-FR', fr],
    ['it-IT', it_],
  ])('%s has the English keys and placeholders', (_locale, catalogue) => {
    expect(shape(catalogue.breachConfigurations)).toEqual(
      shape(en.breachConfigurations)
    )
  })
})
