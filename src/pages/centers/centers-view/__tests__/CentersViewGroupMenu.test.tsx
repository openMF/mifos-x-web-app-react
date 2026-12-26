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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import centersLocale from '@/locales/en-US/centers.json'

const { retrieveCenterMock } = vi.hoisted(() => ({
  retrieveCenterMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  CentersApi: class {
    retrieveOne14 = retrieveCenterMock
  },
}))
vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))
vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({ can: () => true }),
}))

import CentersView from '../CentersView'

const Location = () => {
  const { pathname, search } = useLocation()
  return <p data-testid="location">{pathname + search}</p>
}

const openMenuItem = async (name: string) => {
  render(
    <MemoryRouter initialEntries={['/centers/35']}>
      <Routes>
        <Route path="/centers/:id" element={<CentersView />} />
        <Route path="*" element={<Location />} />
      </Routes>
    </MemoryRouter>
  )
  await screen.findByText(/Head Office/)
  const [menu] = screen
    .getAllByRole('button')
    .filter(button => button.getAttribute('aria-haspopup') === 'menu')
  fireEvent.keyDown(menu, { key: 'Enter' })
  fireEvent.click(await screen.findByRole('menuitem', { name }))
}

describe('CentersView group menu', () => {
  beforeEach(() => {
    i18next.addResourceBundle('en-US', 'centers', centersLocale)
    vi.clearAllMocks()
    retrieveCenterMock.mockResolvedValue({
      data: {
        id: 35,
        name: 'Center 35',
        officeName: 'Head Office',
        active: true,
      },
    })
  })

  afterEach(() => {
    cleanup()
  })

  it.each([
    ['Add Group', '/groups/create?centerId=35'],
    ['Manage Groups', '/centers/35/actions/manage-groups'],
  ])('%s opens %s', async (item, url) => {
    await openMenuItem(item)

    expect(screen.getByTestId('location').textContent).toBe(url)
  })
})
