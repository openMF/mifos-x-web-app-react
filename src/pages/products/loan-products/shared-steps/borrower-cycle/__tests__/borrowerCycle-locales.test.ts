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

/** Every key path with its {{placeholders}}, e.g. "lists.principal". */
const shape = (value: unknown, path = ''): string[] =>
  typeof value === 'object' && value !== null
    ? Object.entries(value).flatMap(([key, child]) =>
        shape(child, `${path}.${key}`)
      )
    : [[path, ...(String(value).match(/{{\w+}}/g) ?? []).sort()].join(' ')]

describe('loan cycle translations', () => {
  it.each([
    ['es-ES', es.loanProductBorrowerCycle],
    ['fr-FR', fr.loanProductBorrowerCycle],
    ['it-IT', it_.loanProductBorrowerCycle],
  ])('%s has exactly the English keys and placeholders', (_locale, texts) => {
    expect(shape(texts).sort()).toEqual(
      shape(en.loanProductBorrowerCycle).sort()
    )
  })
})
