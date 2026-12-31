/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import {
  hasActiveTemplate,
  PRODUCT_CARDS,
  TEMPLATE_CATEGORIES,
  type ProductCard,
} from '../config/productCards'

describe('loan product template cards', () => {
  it('lists the Angular landing page cards in the same order', () => {
    expect(PRODUCT_CARDS.map(card => card.id)).toEqual([
      'customAdvanced',
      'personal',
      'twoWheeler',
      'jlg',
      'education',
      'home',
      'mortgage',
      'agriculture',
      'auto',
      'gold',
      'consumerDurable',
      'loanAgainstSecurities',
      'creditCardEmi',
      'bnpl',
      'invoiceDiscounting',
      'merchantCashAdvance',
      'lineOfCredit',
    ])
  })

  it('keeps the Angular wizard paths, so links carry over', () => {
    const routes = PRODUCT_CARDS.flatMap(card => card.route ?? [])
    expect(routes).toEqual([
      'custom-advanced',
      'personal-loan',
      'two-wheeler-loan',
      'jlg-loan',
      'education-loan',
      'home-loan',
      'mortgage-loan',
      'agriculture-loan',
      'auto-loan',
      'gold-loan',
      'consumer-durable-loan',
      'loan-against-securities',
      'credit-card-emi-loan',
      'bnpl-loan',
    ])
    expect(new Set(routes).size).toBe(routes.length)
  })

  it('gives every active card a route to open', () => {
    const active = PRODUCT_CARDS.filter(card => card.status === 'active')
    expect(active.every(card => card.route)).toBe(true)
  })

  it('puts every card but Custom/Advanced in a category, and no category is empty', () => {
    const uncategorized = PRODUCT_CARDS.filter(card => !card.category)
    expect(uncategorized.map(card => card.id)).toEqual(['customAdvanced'])
    for (const category of TEMPLATE_CATEGORIES) {
      expect(PRODUCT_CARDS.some(card => card.category === category)).toBe(true)
    }
  })

  describe('hasActiveTemplate', () => {
    const card = (status: ProductCard['status']): ProductCard => ({
      ...PRODUCT_CARDS[1],
      status,
    })

    it('is false while every card is upcoming', () => {
      expect(hasActiveTemplate([card('upcoming'), card('upcoming')])).toBe(
        false
      )
    })

    it('is true once one card is active', () => {
      expect(hasActiveTemplate([card('upcoming'), card('active')])).toBe(true)
    })

    it('matches the shipped cards: the ported templates are active', () => {
      expect(hasActiveTemplate()).toBe(true)
      expect(
        PRODUCT_CARDS.filter(card => card.status === 'active').map(
          card => card.id
        )
      ).toEqual([
        'personal',
        'twoWheeler',
        'jlg',
        'education',
        'home',
        'mortgage',
        'agriculture',
        'auto',
        'gold',
        'consumerDurable',
        'loanAgainstSecurities',
      ])
    })
  })
})
