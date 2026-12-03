/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  cardTextKey,
  TEMPLATE_CATEGORIES,
  type CardTextKey,
  type ProductCard,
  type TemplateCategory,
} from './productCards'

export type CategoryFilter = TemplateCategory | 'all'

export interface CardFilter {
  query: string
  category: CategoryFilter
}

type Translate = (key: CardTextKey) => string

/**
 * Lower-cased and stripped of accents, so "educacion" finds "Educación" and
 * "pret" finds "Prêt".
 */
export const normalizeSearchText = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase()
    .trim()

const matchesQuery = (
  card: ProductCard,
  query: string,
  translate: Translate
) => {
  const needle = normalizeSearchText(query)
  if (!needle) return true
  return [cardTextKey(card.id, 'name'), cardTextKey(card.id, 'description')]
    .map(key => normalizeSearchText(translate(key)))
    .some(text => text.includes(needle))
}

/**
 * The cards to show for a search and a category. The search runs over the
 * translated name and description, so it works in whichever language is on
 * screen. Cards without a category (Custom/Advanced) show under "All" only.
 */
export const filterCards = (
  cards: readonly ProductCard[],
  { query, category }: CardFilter,
  translate: Translate
): ProductCard[] =>
  cards.filter(
    card =>
      (category === 'all' || card.category === category) &&
      matchesQuery(card, query, translate)
  )

/** How many cards each category chip would show for the current search. */
export const countByCategory = (
  cards: readonly ProductCard[],
  query: string,
  translate: Translate
): Record<CategoryFilter, number> => {
  const matching = filterCards(cards, { query, category: 'all' }, translate)
  const counts = { all: matching.length } as Record<CategoryFilter, number>
  for (const category of TEMPLATE_CATEGORIES) {
    counts[category] = matching.filter(
      card => card.category === category
    ).length
  }
  return counts
}

/** Reads a category value, falling back to "All" for anything unknown. */
export const parseCategory = (value: string | null): CategoryFilter =>
  (TEMPLATE_CATEGORIES as readonly string[]).includes(value ?? '')
    ? (value as TemplateCategory)
    : 'all'

/** The filter a URL holds: `?q=<search>&category=<category>`. */
export const filterFromSearchParams = (
  params: URLSearchParams
): CardFilter => ({
  query: params.get('q') ?? '',
  category: parseCategory(params.get('category')),
})

/** The URL parameters for a filter, leaving out the defaults. */
export const filterToSearchParams = ({
  query,
  category,
}: CardFilter): Record<string, string> => ({
  ...(query ? { q: query } : {}),
  ...(category !== 'all' ? { category } : {}),
})
