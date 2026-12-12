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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import productsLocale from '@/locales/en-US/products.json'

const { retrieveOneMock, retrieveAllMock, updateMock } = vi.hoisted(() => ({
  retrieveOneMock: vi.fn(),
  retrieveAllMock: vi.fn(),
  updateMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  FloatingRatesApi: class {
    retrieveOne13 = retrieveOneMock
    retrieveAll22 = retrieveAllMock
    updateFloatingRate = updateMock
  },
}))
vi.mock('@/lib/business-date', () => ({
  businessDateInputValue: () => Promise.resolve('2026-12-12'),
}))

import EditFloatingRate from '../EditFloatingRate'

const rate = (isDifferential = false) => ({
  id: 1,
  name: 'Prime',
  isBaseLendingRate: false,
  isActive: true,
  ratePeriods: [
    {
      fromDate: [2030, 1, 1],
      interestRate: 5,
      isDifferentialToBaseLendingRate: isDifferential,
    },
  ],
})

const baseRate = (id: number, isActive = true) => ({
  id,
  isBaseLendingRate: true,
  isActive,
})

const renderEdit = () =>
  render(
    <MemoryRouter initialEntries={['/products/floating-rates/1/edit']}>
      <Routes>
        <Route
          path="/products/floating-rates/:id/edit"
          element={<EditFloatingRate />}
        />
        <Route path="/products/floating-rates/:id" element={<p>view</p>} />
      </Routes>
    </MemoryRouter>
  )

const differentialBox = () =>
  screen.getByRole('checkbox', {
    name: 'Is Differential for period 1',
  }) as HTMLButtonElement

describe('EditFloatingRate', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'products')) {
      i18next.addResourceBundle('en-US', 'products', productsLocale)
    }
    vi.clearAllMocks()
    updateMock.mockResolvedValue({ data: { resourceId: 1 } })
  })

  afterEach(cleanup)

  it('loads the rate and saves the changes with PUT', async () => {
    retrieveOneMock.mockResolvedValue({ data: rate() })
    retrieveAllMock.mockResolvedValue({ data: [baseRate(2)] })
    renderEdit()

    const name = (await screen.findByLabelText(
      'Floating Rate Name *'
    )) as HTMLInputElement
    expect(name.value).toBe('Prime')
    fireEvent.change(name, { target: { value: 'Prime 2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await screen.findByText('view')
    expect(updateMock).toHaveBeenCalledWith(1, {
      name: 'Prime 2',
      isBaseLendingRate: false,
      isActive: true,
      ratePeriods: [
        {
          fromDate: '2030-01-01',
          interestRate: 5,
          isDifferentialToBaseLendingRate: false,
          locale: 'en',
          dateFormat: 'yyyy-MM-dd',
        },
      ],
    })
  })

  it('offers Is Differential while another rate is an active base lending rate', async () => {
    retrieveOneMock.mockResolvedValue({ data: rate() })
    retrieveAllMock.mockResolvedValue({ data: [baseRate(2)] })
    renderEdit()

    await screen.findByLabelText('Floating Rate Name *')
    await vi.waitFor(() => expect(differentialBox().disabled).toBe(false))
  })

  it.each([
    ['no base lending rate', []],
    ['only an inactive base lending rate', [baseRate(2, false)]],
    ['only the edited rate as base lending rate', [baseRate(1)]],
  ])('keeps Is Differential off with %s', async (_, rates) => {
    retrieveOneMock.mockResolvedValue({ data: rate() })
    retrieveAllMock.mockResolvedValue({ data: rates })
    renderEdit()

    await screen.findByText(productsLocale.floatingRate.periods.noBaseRateNote)
    expect(differentialBox().disabled).toBe(true)
  })

  it('keeps a period that has started as it is and sends only the upcoming ones', async () => {
    retrieveOneMock.mockResolvedValue({
      data: {
        ...rate(),
        ratePeriods: [
          { fromDate: [2026, 6, 25], interestRate: 10 },
          { fromDate: [2030, 1, 1], interestRate: 5 },
        ],
      },
    })
    retrieveAllMock.mockResolvedValue({ data: [] })
    renderEdit()

    await screen.findByText(productsLocale.floatingRate.periods.startedNote)
    const started = screen.getByLabelText(
      'From Date for period 1'
    ) as HTMLInputElement
    expect(started.disabled).toBe(true)
    expect(screen.queryByRole('button', { name: 'Remove period 1' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await screen.findByText('view')
    expect(updateMock.mock.calls[0][1].ratePeriods).toEqual([
      expect.objectContaining({ fromDate: '2030-01-01', interestRate: 5 }),
    ])
  })

  it('does not pretend to remove every upcoming period', async () => {
    retrieveOneMock.mockResolvedValue({
      data: {
        ...rate(),
        ratePeriods: [
          { fromDate: [2026, 6, 25], interestRate: 10 },
          { fromDate: [2030, 1, 1], interestRate: 5 },
        ],
      },
    })
    retrieveAllMock.mockResolvedValue({ data: [] })
    renderEdit()

    await screen.findByText(productsLocale.floatingRate.periods.startedNote)
    fireEvent.click(screen.getByRole('button', { name: 'Remove period 2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect((await screen.findByRole('alert')).textContent).toBe(
      productsLocale.floatingRate.validation.upcomingPeriodRequired
    )
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('refuses to save a differential period Fineract would reject', async () => {
    retrieveOneMock.mockResolvedValue({ data: rate(true) })
    retrieveAllMock.mockResolvedValue({ data: [] })
    renderEdit()

    await screen.findByText(productsLocale.floatingRate.periods.noBaseRateNote)
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Period 1 cannot be differential'
    )
    expect(updateMock).not.toHaveBeenCalled()
  })
})
