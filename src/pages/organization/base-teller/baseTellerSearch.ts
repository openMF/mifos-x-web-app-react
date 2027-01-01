/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { BaseTellerWorkflow } from './types'

export interface SearchableOperation {
  workflow: BaseTellerWorkflow
  label: string
  description: string
  terms: readonly string[]
}

/** Splits a comma-separated translated synonym string; ignores untranslated keys. */
export function parseSearchTerms(
  rawTerms: string,
  termsKey: string
): readonly string[] {
  if (!rawTerms || rawTerms === termsKey) return []
  return rawTerms
    .split(',')
    .map(term => term.trim())
    .filter(Boolean)
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

/**
 * Scores and filters operations by prefix/substring match against label,
 * description, and synonyms. Empty queries return an empty list.
 */
export function searchOperations(
  operations: readonly SearchableOperation[],
  rawQuery: string
): SearchableOperation[] {
  const query = normalize(rawQuery)
  if (!query) return []

  const scored = operations
    .map(entry => {
      const label = normalize(entry.label)
      const description = normalize(entry.description)
      const terms = entry.terms.map(normalize)

      let score = 0
      if (label === query) score = 100
      else if (label.startsWith(query)) score = 80
      else if (label.includes(query)) score = 60
      else if (terms.some(term => term === query)) score = 50
      else if (terms.some(term => term.startsWith(query))) score = 40
      else if (terms.some(term => term.includes(query))) score = 30
      else if (description.includes(query)) score = 20

      return { entry, score }
    })
    .filter(item => item.score > 0)

  scored.sort(
    (a, b) => b.score - a.score || a.entry.label.localeCompare(b.entry.label)
  )
  return scored.map(item => item.entry)
}
