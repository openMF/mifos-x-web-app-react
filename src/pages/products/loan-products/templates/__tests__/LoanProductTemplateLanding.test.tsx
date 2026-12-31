/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import productsLocale from '@/locales/en-US/products.json'

import LoanProductTemplateLanding from '../LoanProductTemplateLanding'

/** Shows where the page navigated to. */
const Location = () => {
  const { pathname, search } = useLocation()
  return <output data-testid="location">{pathname + search}</output>
}

const renderLanding = (url = '/products/loan-products/create') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/products/loan-products/create"
          element={
            <>
              <LoanProductTemplateLanding />
              <Location />
            </>
          }
        />
        <Route
          path="/products/loan-products/create/:template"
          element={<Location />}
        />
      </Routes>
    </MemoryRouter>
  )

const cardTitles = () =>
  screen.queryAllByRole('heading', { level: 2 }).map(h => h.textContent)

const location = () => screen.getByTestId('location').textContent

describe('LoanProductTemplateLanding', () => {
  beforeAll(() => {
    if (!i18next.hasResourceBundle('en-US', 'products')) {
      i18next.addResourceBundle('en-US', 'products', productsLocale)
    }
  })

  afterEach(() => {
    cleanup()
  })

  it('offers the classic form', () => {
    renderLanding()

    fireEvent.click(screen.getByRole('link', { name: 'Use the classic form' }))

    expect(location()).toBe('/products/loan-products/create/classic')
  })

  it('shows every template card in the Angular order', () => {
    renderLanding()

    expect(
      screen.getByRole('heading', { level: 1, name: 'Loan product creation' })
    ).toBeTruthy()
    expect(cardTitles()).toHaveLength(17)
    expect(cardTitles().slice(0, 3)).toEqual([
      'Custom / Advanced',
      'Personal Loan',
      'Two Wheeler Loan',
    ])
  })

  it('opens an active template and offers nothing on an upcoming one', () => {
    renderLanding()

    const upcoming = screen
      .getByRole('heading', { name: 'BNPL' })
      .closest('[data-slot="card"]') as HTMLElement
    expect(upcoming.getAttribute('aria-disabled')).toBe('true')
    expect(within(upcoming).getByText('Upcoming')).toBeTruthy()
    expect(within(upcoming).queryByRole('button')).toBeNull()

    fireEvent.click(
      screen.getByRole('button', { name: 'Create: Personal Loan' })
    )
    expect(location()).toBe('/products/loan-products/create/personal-loan')
  })

  it.each([
    ['JLG Loan', 'jlg-loan'],
    ['Education Loan', 'education-loan'],
    ['Agriculture Loan', 'agriculture-loan'],
    ['Auto Loan', 'auto-loan'],
    ['Consumer Durable Loan', 'consumer-durable-loan'],
    ['Gold Loan', 'gold-loan'],
    ['Loan vs Securities / FD', 'loan-against-securities'],
  ])('opens the %s template', (name, path) => {
    renderLanding()

    fireEvent.click(screen.getByRole('button', { name: `Create: ${name}` }))

    expect(location()).toBe(`/products/loan-products/create/${path}`)
  })

  it('filters by search and keeps the search in the URL', () => {
    renderLanding()

    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'gold' },
    })

    expect(cardTitles()).toEqual(['Gold Loan'])
    expect(location()).toBe('/products/loan-products/create?q=gold')
  })

  it('filters by category and counts each chip', () => {
    renderLanding()

    const secured = screen.getByRole('radio', { name: /Secured/ })
    expect(secured.textContent).toBe('Secured4')
    fireEvent.click(secured)

    expect(cardTitles()).toEqual([
      'Home Loan',
      'Mortgage Loan (LAP)',
      'Gold Loan',
      'Loan vs Securities / FD',
    ])
    expect(location()).toBe('/products/loan-products/create?category=secured')
  })

  it('restores the search and the category from the URL', () => {
    renderLanding('/products/loan-products/create?q=loan&category=vehicle')

    expect(cardTitles()).toEqual([
      'Two Wheeler Loan',
      'Auto Loan',
      'Consumer Durable Loan',
    ])
    expect(
      screen
        .getByRole('radio', { name: /Vehicle & durables/ })
        .getAttribute('aria-checked')
    ).toBe('true')
  })

  it('explains an empty result and clears the filters', () => {
    renderLanding('/products/loan-products/create?q=crypto&category=retail')

    expect(cardTitles()).toEqual([])
    expect(screen.getByText('No templates match "crypto"')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))

    expect(cardTitles()).toHaveLength(17)
    expect(location()).toBe('/products/loan-products/create')
  })
})
