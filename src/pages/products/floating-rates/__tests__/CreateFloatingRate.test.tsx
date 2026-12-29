/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import productsLocale from '@/locales/en-US/products.json'

const { createMock, settingMock } = vi.hoisted(() => ({
  createMock: vi.fn(),
  settingMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  FloatingRatesApi: class {
    createFloatingRate = createMock
    retrieveAll22 = vi.fn().mockResolvedValue({ data: [] })
  },
  GlobalConfigurationApi: class {
    retrieveOneByName = settingMock
  },
  BusinessDateManagementApi: class {},
}))

import CreateFloatingRate from '../CreateFloatingRate'

beforeEach(() => {
  if (!i18next.hasResourceBundle('en-US', 'products')) {
    i18next.addResourceBundle('en-US', 'products', productsLocale)
  }
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('creates a rate when the user may not read the business date setting', async () => {
  // CREATE_FLOATINGRATE without READ_CONFIGURATION
  settingMock.mockRejectedValue({ response: { status: 403 } })
  createMock.mockResolvedValue({ data: { resourceId: 3 } })
  render(
    <MemoryRouter initialEntries={['/products/floating-rates/create']}>
      <Routes>
        <Route
          path="/products/floating-rates/create"
          element={<CreateFloatingRate />}
        />
        <Route path="/products/floating-rates/:id" element={<p>view</p>} />
      </Routes>
    </MemoryRouter>
  )

  fireEvent.change(screen.getByLabelText('Floating Rate Name *'), {
    target: { value: 'Prime' },
  })
  fireEvent.click(screen.getByRole('button', { name: /add/i }))
  const fromDate = screen.getByLabelText(
    'From Date for period 1'
  ) as HTMLInputElement
  await vi.waitFor(() => expect(fromDate.disabled).toBe(false))
  fireEvent.change(fromDate, { target: { value: '2099-01-01' } })
  fireEvent.change(screen.getByLabelText('Interest Rate for period 1'), {
    target: { value: '5' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

  await screen.findByText('view')
  expect(createMock).toHaveBeenCalledWith(
    expect.objectContaining({
      name: 'Prime',
      ratePeriods: [
        expect.objectContaining({ fromDate: '2099-01-01', interestRate: 5 }),
      ],
    })
  )
})
