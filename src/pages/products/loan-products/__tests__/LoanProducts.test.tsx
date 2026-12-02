/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import productsLocale from '@/locales/en-US/products.json'

const templates = vi.hoisted(() => ({ active: false }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  LoanProductsApi: class {
    retrieveAllLoanProducts = vi.fn().mockResolvedValue({ data: [] })
  },
}))

vi.mock('../templates/config/productCards', async importOriginal => ({
  ...(await importOriginal<
    typeof import('../templates/config/productCards')
  >()),
  hasActiveTemplate: () => templates.active,
}))

import LoanProducts from '../LoanProducts'

const Location = () => (
  <output data-testid="location">{useLocation().pathname}</output>
)

const openCreateMenu = () => {
  render(
    <MemoryRouter initialEntries={['/products/loan-products']}>
      <Routes>
        <Route path="/products/loan-products" element={<LoanProducts />} />
        <Route path="*" element={<Location />} />
      </Routes>
    </MemoryRouter>
  )
  fireEvent.keyDown(screen.getByRole('button', { name: 'Create' }), {
    key: 'Enter',
  })
}

describe('LoanProducts Create menu', () => {
  beforeAll(() => {
    if (!i18next.hasResourceBundle('en-US', 'products')) {
      i18next.addResourceBundle('en-US', 'products', productsLocale)
    }
  })

  afterEach(() => {
    cleanup()
    templates.active = false
  })

  it('opens the classic form', () => {
    openCreateMenu()

    fireEvent.click(
      screen.getByRole('menuitem', { name: 'Create Loan Product (Classic)' })
    )

    expect(screen.getByTestId('location').textContent).toBe(
      '/products/loan-products/create/classic'
    )
  })

  it('hides the templates while none can be opened', () => {
    openCreateMenu()

    expect(screen.getAllByRole('menuitem')).toHaveLength(1)
    expect(
      screen.queryByRole('menuitem', {
        name: 'Create Loan Product (Convenient)',
      })
    ).toBeNull()
  })

  it('offers the templates once one can be opened', () => {
    templates.active = true
    openCreateMenu()

    fireEvent.click(
      screen.getByRole('menuitem', { name: 'Create Loan Product (Convenient)' })
    )

    expect(screen.getByTestId('location').textContent).toBe(
      '/products/loan-products/create'
    )
  })
})
