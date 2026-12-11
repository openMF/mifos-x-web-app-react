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

import organization from '@/locales/en-US/organization.json'

const { retrieveOffices } = vi.hoisted(() => ({ retrieveOffices: vi.fn() }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  OfficesApi: class {
    retrieveOffices = retrieveOffices
  },
}))

import Offices from '../Offices'

const CurrentPath = () => <div data-testid="path">{useLocation().pathname}</div>

describe('Offices', () => {
  beforeAll(() => {
    i18next.addResourceBundle('en-US', 'organization', organization)
  })
  afterEach(() => cleanup())

  it('opens the Offices bulk import page from Import Offices', async () => {
    retrieveOffices.mockResolvedValue({ data: [] })

    render(
      <MemoryRouter initialEntries={['/organization/offices']}>
        <Routes>
          <Route path="/organization/offices" element={<Offices />} />
          <Route path="*" element={<CurrentPath />} />
        </Routes>
      </MemoryRouter>
    )

    fireEvent.click(
      await screen.findByRole('button', { name: /Import Offices/ })
    )

    expect(screen.getByTestId('path').textContent).toBe(
      '/organization/bulk-import/offices'
    )
  })
})
