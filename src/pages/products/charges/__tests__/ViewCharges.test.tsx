/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { retrieveMock } = vi.hoisted(() => ({ retrieveMock: vi.fn() }))

vi.mock('@/fineract-api', () => ({
  ChargesApi: class {
    retrieveCharge = retrieveMock
  },
}))
vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))

import ViewCharges from '../ViewCharges'

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/products/charges/3']}>
      <Routes>
        <Route path="/products/charges/:id" element={<ViewCharges />} />
      </Routes>
    </MemoryRouter>
  )

describe('ViewCharges tax group', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('shows the tax group name', async () => {
    retrieveMock.mockResolvedValue({
      data: {
        id: 3,
        name: 'Annual fee',
        taxGroup: { id: 5, name: 'VAT group' },
      },
    })
    renderPage()
    expect(await screen.findByText('Tax Group')).toBeTruthy()
    expect(screen.getByText('VAT group')).toBeTruthy()
  })

  it('has no Tax Group row when the charge has none', async () => {
    retrieveMock.mockResolvedValue({ data: { id: 3, name: 'Annual fee' } })
    renderPage()
    await screen.findByText('Charge Details')
    expect(screen.queryByText('Tax Group')).toBeNull()
  })
})
