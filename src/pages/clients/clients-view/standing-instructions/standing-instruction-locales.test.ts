/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'

import en from '@/locales/en-US/clients.json'
import es from '@/locales/es-ES/clients.json'
import fr from '@/locales/fr-FR/clients.json'
import italian from '@/locales/it-IT/clients.json'
import { INITIAL_FORM, type FieldError } from './standing-instruction-form'

/** Every text in the block, by its key path, e.g. "fields.name" */
const texts = (value: object, prefix = ''): [string, string][] =>
  Object.entries(value).flatMap(([key, child]) =>
    typeof child === 'object'
      ? texts(child, `${prefix}${key}.`)
      : [[`${prefix}${key}`, String(child)]]
  )

const english = Object.fromEntries(texts(en.createStandingInstruction))

/** Braces count only in complete pairs, so "{{name" fails */
const placeholders = (text: string) => text.match(/{{\w+}}/g)?.sort() ?? []

describe('create standing instruction translations', () => {
  it.each([
    ['es-ES', es],
    ['fr-FR', fr],
    ['it-IT', italian],
  ])('%s has the English keys and placeholders', (_locale, catalogue) => {
    const translated = Object.fromEntries(
      texts(catalogue.createStandingInstruction)
    )

    expect(Object.keys(translated).sort()).toEqual(Object.keys(english).sort())
    for (const [key, text] of Object.entries(translated)) {
      expect(text.trim(), key).not.toBe('')
      expect(placeholders(text), key).toEqual(placeholders(english[key]))
      expect(text.replace(/{{\w+}}/g, ''), key).not.toMatch(/[{}]/)
    }
  })

  it('labels every field and names every error', () => {
    const errors: Record<FieldError, true> = {
      required: true,
      positiveAmount: true,
      wholeNumber: true,
      dateRange: true,
      endBeforeStart: true,
    }

    for (const field of [...Object.keys(INITIAL_FORM), 'applicant']) {
      expect(english).toHaveProperty([`fields.${field}`])
    }
    for (const error of Object.keys(errors)) {
      expect(english).toHaveProperty([`errors.${error}`])
    }
  })
})
