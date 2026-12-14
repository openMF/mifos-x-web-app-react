/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import organization from '@/locales/en-US/organization.json'

const { retrieveOffice } = vi.hoisted(() => ({ retrieveOffice: vi.fn() }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  OfficesApi: class {
    retrieveOffice = retrieveOffice
  },
}))

vi.mock('@/components/datatables/useEntityDatatables', () => ({
  useEntityDatatables: () => [],
}))

import ViewOffices from '../ViewOffices'

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/organization/offices/:id" element={<ViewOffices />} />
      </Routes>
    </MemoryRouter>
  )

describe('ViewOffices', () => {
  beforeAll(() => {
    i18next.addResourceBundle('en-US', 'organization', organization)
  })
  afterEach(() => {
    cleanup()
    retrieveOffice.mockReset()
  })

  it('shows an error and does not fetch for a non-numeric office id', async () => {
    renderAt('/organization/offices/import')

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Resource not found.'
    )
    expect(retrieveOffice).not.toHaveBeenCalled()
  })

  it('shows an error when the office cannot be loaded', async () => {
    retrieveOffice.mockRejectedValue(new Error('boom'))

    renderAt('/organization/offices/7')

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(retrieveOffice).toHaveBeenCalledWith(7)
  })
})
