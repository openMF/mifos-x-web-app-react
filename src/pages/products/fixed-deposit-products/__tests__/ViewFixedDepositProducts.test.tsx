/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { retrieveOne20Mock } = vi.hoisted(() => ({
  retrieveOne20Mock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  FixedDepositProductApi: class {
    retrieveOne20 = retrieveOne20Mock
  },
}))

import ViewFixedDepositProducts from '../ViewFixedDepositProducts'

const usd = { code: 'USD', name: 'US Dollar', decimalPlaces: 2 }

const renderProduct = (product: Record<string, unknown>) => {
  retrieveOne20Mock.mockResolvedValue({
    data: { id: 1, name: 'FD Product', ...product },
  })
  render(
    <MemoryRouter initialEntries={['/products/fixed-deposit-products/1']}>
      <Routes>
        <Route
          path="/products/fixed-deposit-products/:id"
          element={<ViewFixedDepositProducts />}
        />
      </Routes>
    </MemoryRouter>
  )
}

const depositAmountCell = () =>
  screen.getByText('Deposit Amount:').nextElementSibling

describe('ViewFixedDepositProducts deposit amount', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('shows the saved deposit amount, not the maximum deposit term', async () => {
    renderProduct({ currency: usd, depositAmount: 1250, maxDepositTerm: 24 })

    await waitFor(() =>
      expect(depositAmountCell()?.textContent).toBe('$1,250.00')
    )
    expect(retrieveOne20Mock).toHaveBeenCalledWith(1)
  })

  it('shows the saved deposit amount when the product has no maximum term', async () => {
    renderProduct({ currency: usd, depositAmount: 2300 })

    await waitFor(() =>
      expect(depositAmountCell()?.textContent).toBe('$2,300.00')
    )
  })

  it('uses the currency decimal places', async () => {
    renderProduct({
      currency: { code: 'JPY', name: 'Japanese Yen', decimalPlaces: 0 },
      depositAmount: 150000,
      maxDepositTerm: 24,
    })

    await waitFor(() =>
      expect(depositAmountCell()?.textContent).toBe('¥150,000')
    )
  })

  it('never falls back to the maximum deposit term', async () => {
    renderProduct({ currency: usd, maxDepositTerm: 24 })

    await screen.findByText('US Dollar')
    expect(depositAmountCell()?.textContent).toBe('—')
  })
})

describe('ViewFixedDepositProducts interest terms', () => {
  afterEach(() => {
    cleanup()
  })

  it('shows the readable value of each interest setting, not its code', async () => {
    renderProduct({
      interestCompoundingPeriodType: {
        id: 1,
        code: 'savings.interest.period.savingsCompoundingInterestPeriodType.daily',
        value: 'Daily',
      },
      interestPostingPeriodType: {
        id: 4,
        code: 'savings.interest.posting.period.savingsPostingInterestPeriodType.monthly',
        value: 'Monthly',
      },
      interestCalculationType: {
        id: 1,
        code: 'savingsInterestCalculationType.dailybalance',
        value: 'Daily Balance',
      },
      interestCalculationDaysInYearType: {
        id: 365,
        code: 'savingsInterestCalculationDaysInYearType.days365',
        value: '365 Days',
      },
      preClosurePenalInterestOnType: {
        id: 1,
        code: 'preClosurePenalInterestOnType.wholeTerm',
        value: 'Whole term',
      },
    })

    await waitFor(() =>
      expect(
        screen.getByText('Interest Compounding Period:').nextElementSibling
          ?.textContent
      ).toBe('Daily')
    )
    expect(
      screen.getByText('Interest Posting Period:').nextElementSibling
        ?.textContent
    ).toBe('Monthly')
    expect(
      screen.getByText('Interest Calculated using:').nextElementSibling
        ?.textContent
    ).toBe('Daily Balance')
    expect(
      screen.getByText('Days in Year:').nextElementSibling?.textContent
    ).toBe('365 Days')
    expect(
      screen.getByText('Apply Penal Interest (less):').nextElementSibling
        ?.textContent
    ).toBe('Whole term')
    expect(screen.queryByText(/savingsInterestCalculationType/)).toBeNull()
  })
})
