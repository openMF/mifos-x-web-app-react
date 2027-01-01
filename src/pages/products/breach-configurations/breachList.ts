/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { Breach } from './breachesApi'

export const BREACH_COLUMNS = [
  'id',
  'name',
  'frequency',
  'calculationType',
  'amount',
] as const

export type BreachColumn = (typeof BREACH_COLUMNS)[number]

export type BreachSort = { column: BreachColumn; ascending: boolean }

/** The values as the list shows them, in the user's language */
export type BreachLabels = {
  frequency: (breach: Breach) => string
  frequencyType: (breach: Breach) => string
  calculationType: (breach: Breach) => string
  amount: (breach: Breach) => string
}

/** Some languages group digits with a no-break space, which nobody types */
const searchable = (value: unknown) =>
  String(value ?? '')
    .replace(/\s+/g, ' ')
    .toLowerCase()

/** Matches any column, by the text shown or by Fineract's value */
export const filterBreaches = (
  breaches: Breach[],
  term: string,
  labels: BreachLabels
): Breach[] => {
  const wanted = searchable(term).trim()
  if (!wanted) return breaches
  return breaches.filter(breach =>
    [
      breach.id,
      breach.name,
      `${labels.frequency(breach)} ${labels.frequencyType(breach)}`,
      `${breach.breachFrequency ?? ''} ${labels.frequencyType(breach)}`,
      `${breach.breachFrequency ?? ''} ${breach.breachFrequencyType?.code ?? ''}`,
      labels.calculationType(breach),
      breach.breachAmountCalculationType?.code,
      labels.amount(breach),
      breach.breachAmount,
    ].some(value => searchable(value).includes(wanted))
  )
}

export const sortBreaches = (
  breaches: Breach[],
  sort: BreachSort | null,
  labels: BreachLabels
): Breach[] => {
  if (!sort) return breaches
  const value = (breach: Breach): string | number => {
    switch (sort.column) {
      case 'id':
        return breach.id
      case 'name':
        return breach.name
      case 'frequency':
        return breach.breachFrequency ?? 0
      case 'calculationType':
        return labels.calculationType(breach)
      case 'amount':
        return Number(breach.breachAmount ?? 0)
    }
  }
  const direction = sort.ascending ? 1 : -1
  return [...breaches].sort((a, b) => {
    const x = value(a)
    const y = value(b)
    return (
      direction *
      (typeof x === 'number' && typeof y === 'number'
        ? x - y
        : String(x).localeCompare(String(y)))
    )
  })
}
