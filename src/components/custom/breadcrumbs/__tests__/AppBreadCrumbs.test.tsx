/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import commonEs from '@/locales/es-ES/common.json'
import productsEs from '@/locales/es-ES/products.json'

const items = [
  { label: 'Home', href: '/home' },
  { label: 'Clients', current: true },
]

describe('AppBreadCrumbs', () => {
  beforeEach(() => {
    document.title = 'Mifos X'
  })

  afterEach(async () => {
    await i18next.changeLanguage('en-US')
    document.title = 'Mifos X'
  })

  it('does not render a heading by default and updates document.title from the last crumb', () => {
    render(
      <MemoryRouter>
        <AppBreadCrumbs items={items} />
      </MemoryRouter>
    )

    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(document.title).toBe('Clients')
  })

  it('renders the last crumb as an h1 when showTitle is true', () => {
    render(
      <MemoryRouter>
        <AppBreadCrumbs showTitle items={items} />
      </MemoryRouter>
    )

    const heading = screen.getByRole('heading', { level: 1, name: 'Clients' })
    expect(heading).toBeTruthy()
    expect(document.title).toBe('Clients')
  })

  it('prefers an explicit title prop over the last crumb for both h1 and document.title', () => {
    render(
      <MemoryRouter>
        <AppBreadCrumbs
          title="Create Charge"
          items={[
            { label: 'Home', href: '/home' },
            { label: 'Charges', href: '/products/charges' },
            { label: 'Create', current: true },
          ]}
        />
      </MemoryRouter>
    )

    expect(
      screen.getByRole('heading', { level: 1, name: 'Create Charge' })
    ).toBeTruthy()
    expect(document.title).toBe('Create Charge')
  })

  it('does not render an empty h1 when showTitle is true and the last label is blank', () => {
    render(
      <MemoryRouter>
        <AppBreadCrumbs
          showTitle
          items={[
            { label: 'Home', href: '/home' },
            { label: '   ', current: true },
          ]}
        />
      </MemoryRouter>
    )

    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(document.title).toBe('Mifos X')
  })

  it('preserves a leading Copilot unread badge and resets document.title on unmount', () => {
    document.title = '● Mifos X'

    const { unmount } = render(
      <MemoryRouter>
        <AppBreadCrumbs showTitle items={items} />
      </MemoryRouter>
    )

    expect(document.title).toBe('● Clients')

    unmount()
    expect(document.title).toBe('● Mifos X')
  })

  it('qualifies generic action labels like Create or Edit with the parent crumb in document.title', () => {
    render(
      <MemoryRouter>
        <AppBreadCrumbs
          items={[
            { label: 'Home', href: '/home' },
            { label: 'Products', href: '/products' },
            { label: 'Loan Products', href: '/products/loan-products' },
            { label: 'Create', current: true },
          ]}
        />
      </MemoryRouter>
    )

    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(document.title).toBe('Create Loan Products')
  })

  it('translates legacy hardcoded English Create breadcrumbs and tab titles when language switches', async () => {
    if (!i18next.hasResourceBundle('es-ES', 'common')) {
      i18next.addResourceBundle('es-ES', 'common', commonEs)
    }
    if (!i18next.hasResourceBundle('es-ES', 'products')) {
      i18next.addResourceBundle('es-ES', 'products', productsEs)
    }
    await i18next.changeLanguage('es-ES')

    render(
      <MemoryRouter>
        <AppBreadCrumbs
          items={[
            { label: 'Home', href: '/home' },
            { label: 'Products', href: '/products' },
            { label: 'Saving Products', href: '/products/saving-products' },
            { label: 'Create', current: true },
          ]}
        />
      </MemoryRouter>
    )

    expect(screen.getByText('Inicio')).toBeTruthy()
    expect(screen.getByText('Productos')).toBeTruthy()
    expect(screen.getByText('Productos de ahorro')).toBeTruthy()
    expect(screen.getByText('Crear')).toBeTruthy()
    expect(document.title).toBe('Crear Productos de ahorro')
  })

  it('includes a distinct non-generic last crumb in document.title while keeping explicit title as h1', () => {
    render(
      <MemoryRouter>
        <AppBreadCrumbs
          title="Savings Account"
          titleLiteral
          items={[
            { label: 'Home', href: '/home' },
            { label: 'Clients', href: '/clients' },
            { label: '000000005', href: '/clients/1/savings-accounts/5' },
            { label: 'Transactions', current: true },
          ]}
        />
      </MemoryRouter>
    )

    expect(
      screen.getByRole('heading', { level: 1, name: 'Savings Account' })
    ).toBeTruthy()
    expect(document.title).toBe('Savings Account · Transactions')
  })

  it('keeps entity data unchanged when literal or titleLiteral is set even if it matches a static key', async () => {
    if (!i18next.hasResourceBundle('es-ES', 'common')) {
      i18next.addResourceBundle('es-ES', 'common', commonEs)
    }
    await i18next.changeLanguage('es-ES')

    render(
      <MemoryRouter>
        <AppBreadCrumbs
          title="Home"
          titleLiteral
          items={[
            { label: 'Home', href: '/home' },
            { label: 'Home', current: true, literal: true },
          ]}
        />
      </MemoryRouter>
    )

    expect(screen.getByText('Inicio')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeTruthy()
    expect(document.title).toBe('Home')
  })

  it('ignores inherited Object.prototype property names during label lookup', () => {
    render(
      <MemoryRouter>
        <AppBreadCrumbs
          showTitle
          items={[
            { label: 'constructor', href: '/home' },
            { label: 'toString', current: true },
          ]}
        />
      </MemoryRouter>
    )

    expect(
      screen.getByRole('heading', { level: 1, name: 'toString' })
    ).toBeTruthy()
    expect(screen.getByText('constructor')).toBeTruthy()
    expect(document.title).toBe('toString')
  })

  it('does not treat a literal last crumb matching a generic action as an action', () => {
    const { rerender } = render(
      <MemoryRouter>
        <AppBreadCrumbs
          items={[
            { label: 'Loan Products', href: '/products/loan-products' },
            { label: 'Create', literal: true, current: true },
          ]}
        />
      </MemoryRouter>
    )

    expect(document.title).toBe('Create')

    rerender(
      <MemoryRouter>
        <AppBreadCrumbs
          title="Loan Product"
          items={[
            { label: 'Loan Products', href: '/products/loan-products' },
            { label: 'Create', literal: true, current: true },
          ]}
        />
      </MemoryRouter>
    )

    expect(document.title).toBe('Loan Product · Create')

    rerender(
      <MemoryRouter>
        <AppBreadCrumbs
          items={[
            { label: 'Loan Products', href: '/products/loan-products' },
            { label: 'Create', current: true },
          ]}
        />
      </MemoryRouter>
    )

    expect(document.title).toBe('Create Loan Products')
  })

  it('renders keyboard-focusable anchor hrefs and accessible dark-mode link classes for non-current items', () => {
    render(
      <MemoryRouter>
        <AppBreadCrumbs
          items={[
            { label: 'Home', href: '/home' },
            { label: 'Configuration Wizard', current: true, literal: true },
          ]}
        />
      </MemoryRouter>
    )

    const homeLink = screen.getByRole('link', { name: 'Home' })
    expect(homeLink.getAttribute('href')).toBe('/home')
    expect(homeLink.className).toContain('text-blue-700')
    expect(homeLink.className).toContain('dark:text-sky-400')
  })
})
