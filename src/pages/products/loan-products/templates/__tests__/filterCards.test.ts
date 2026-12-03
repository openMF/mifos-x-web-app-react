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
import { PRODUCT_CARDS } from '../config/productCards'
import {
  countByCategory,
  filterCards,
  filterFromSearchParams,
  filterToSearchParams,
  normalizeSearchText,
  parseCategory,
} from '../config/filterCards'

/** Looks a dotted key up in a catalogue, like i18next's `t`. */
const translator = (catalogue: unknown) => (key: string) =>
  String(
    key
      .split('.')
      .reduce<unknown>(
        (node, part) => (node as Record<string, unknown>)?.[part],
        catalogue
      )
  )

const english = translator(en)
const spanish = translator(es)
const ids = (query: string, category = 'all', translate = english) =>
  filterCards(
    PRODUCT_CARDS,
    { query, category: parseCategory(category) },
    translate
  ).map(card => card.id)

describe('normalizeSearchText', () => {
  it('ignores case, accents and surrounding spaces', () => {
    expect(normalizeSearchText('  Préstamo AGRÍCOLA ')).toBe(
      'prestamo agricola'
    )
  })
})

describe('filterCards', () => {
  it('shows every card for an empty search under All', () => {
    expect(ids('')).toHaveLength(PRODUCT_CARDS.length)
  })

  it('matches the card name', () => {
    expect(ids('gold')).toEqual(['gold'])
  })

  it('matches the card description', () => {
    expect(ids('tuition')).toEqual(['education'])
  })

  it('searches the language on screen, ignoring accents and case', () => {
    expect(ids('PRESTAMO PARA ESTUDIOS', 'all', spanish)).toEqual(['education'])
    expect(ids('Education Loan', 'all', spanish)).toEqual([])
  })

  it('keeps only the chosen category', () => {
    expect(ids('', 'secured')).toEqual([
      'home',
      'mortgage',
      'gold',
      'loanAgainstSecurities',
    ])
  })

  it('shows Custom/Advanced under All only', () => {
    expect(ids('complete control')).toEqual(['customAdvanced'])
    expect(ids('complete control', 'retail')).toEqual([])
  })

  it('combines the search with the category', () => {
    expect(ids('loan', 'vehicle')).toEqual([
      'twoWheeler',
      'auto',
      'consumerDurable',
    ])
  })

  it('returns nothing when no card matches', () => {
    expect(ids('cryptocurrency')).toEqual([])
  })
})

describe('countByCategory', () => {
  it('counts every card when there is no search', () => {
    expect(countByCategory(PRODUCT_CARDS, '', english)).toEqual({
      all: 17,
      retail: 3,
      vehicle: 3,
      secured: 4,
      groupAgri: 2,
      creditBusiness: 4,
    })
  })

  it('counts only the cards the search matches', () => {
    expect(countByCategory(PRODUCT_CARDS, 'gold', english)).toEqual({
      all: 1,
      retail: 0,
      vehicle: 0,
      secured: 1,
      groupAgri: 0,
      creditBusiness: 0,
    })
  })
})

describe('parseCategory', () => {
  it('accepts a known category', () => {
    expect(parseCategory('groupAgri')).toBe('groupAgri')
  })

  it('falls back to All for a missing or unknown value', () => {
    expect(parseCategory(null)).toBe('all')
    expect(parseCategory('mortgages')).toBe('all')
  })
})

describe('filter in the URL', () => {
  it('reads the search and the category', () => {
    expect(
      filterFromSearchParams(new URLSearchParams('q=gold&category=secured'))
    ).toEqual({ query: 'gold', category: 'secured' })
  })

  it('reads an empty URL as no search under All', () => {
    expect(filterFromSearchParams(new URLSearchParams(''))).toEqual({
      query: '',
      category: 'all',
    })
  })

  it('writes only what differs from the defaults, spaces included', () => {
    expect(filterToSearchParams({ query: 'gold ', category: 'all' })).toEqual({
      q: 'gold ',
    })
    expect(filterToSearchParams({ query: '', category: 'vehicle' })).toEqual({
      category: 'vehicle',
    })
    expect(filterToSearchParams({ query: '', category: 'all' })).toEqual({})
  })
})
