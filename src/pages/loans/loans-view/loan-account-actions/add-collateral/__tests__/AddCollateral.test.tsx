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
  waitFor,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import loansLocale from '@/locales/en-US/loans.json'

const { newCollateralTemplateMock, createCollateralMock } = vi.hoisted(() => ({
  newCollateralTemplateMock: vi.fn(),
  createCollateralMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  LoanCollateralApi: class {
    newCollateralTemplate = newCollateralTemplateMock
    createCollateral = createCollateralMock
  },
}))

vi.mock('@/components/custom/select/AppSelect', () => ({
  default: ({
    selectLabel,
    selectValue,
    selectOnChange,
    selectOptions,
    selectEmptyMessage,
    disabled,
  }: {
    selectLabel: string
    selectValue: string
    selectOnChange: (val: string) => void
    selectOptions: { id: number | string; name: string }[]
    selectEmptyMessage?: string
    disabled?: boolean
  }) => (
    <div>
      <label htmlFor="mock-collateral-select">{selectLabel}</label>
      <select
        id="mock-collateral-select"
        aria-label={selectLabel}
        value={selectValue}
        disabled={disabled}
        onChange={e => selectOnChange(e.target.value)}
      >
        <option value="">
          {selectOptions.length === 0 ? selectEmptyMessage : 'Select'}
        </option>
        {selectOptions.map(opt => (
          <option key={opt.id} value={String(opt.id)}>
            {opt.name}
          </option>
        ))}
      </select>
    </div>
  ),
}))

import AddCollateral from '../AddCollateral'

function renderAddCollateral(
  initialEntries = ['/clients/1/loans-accounts/42/actions/AddCollateral']
) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <Routes>
        <Route
          path="/clients/:clientId/loans-accounts/:loanId/loan-collateral"
          element={<div>Collateral tab</div>}
        />
        <Route
          path="/clients/:clientId/loans-accounts/:loanId/actions/AddCollateral"
          element={<AddCollateral />}
        />
      </Routes>
    </MemoryRouter>
  )
}

describe('AddCollateral', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'loans')) {
      i18next.addResourceBundle('en-US', 'loans', loansLocale)
    }
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('starts with empty options and disables submit while template is pending', () => {
    newCollateralTemplateMock.mockImplementation(() => new Promise(() => {}))

    renderAddCollateral()

    const select = screen.getByLabelText(
      'Collateral Type*'
    ) as HTMLSelectElement
    expect(select.disabled).toBe(true)
    expect(screen.queryByText('Test Collateral')).toBeNull()

    const submitButton = screen.getByRole('button', {
      name: 'Submit',
    }) as HTMLButtonElement
    expect(submitButton.disabled).toBe(true)
  })

  it('shows a load error and keeps submit disabled when template fetch fails', async () => {
    newCollateralTemplateMock.mockRejectedValueOnce(new Error('Network error'))

    renderAddCollateral()

    await screen.findByText('Failed to load collateral types.')

    fireEvent.change(screen.getByPlaceholderText('Enter value'), {
      target: { value: '1500' },
    })

    const submitButton = screen.getByRole('button', {
      name: 'Submit',
    }) as HTMLButtonElement
    expect(submitButton.disabled).toBe(true)
    expect(createCollateralMock).not.toHaveBeenCalled()
  })

  it('shows empty state and disables submit when template returns no collateral types', async () => {
    newCollateralTemplateMock.mockResolvedValueOnce({
      data: { allowedCollateralTypes: [] },
    })

    renderAddCollateral()

    await waitFor(() => {
      expect(
        screen.getAllByText('No collateral types available').length
      ).toBeGreaterThan(0)
    })

    fireEvent.change(screen.getByPlaceholderText('Enter value'), {
      target: { value: '1500' },
    })

    const submitButton = screen.getByRole('button', {
      name: 'Submit',
    }) as HTMLButtonElement
    expect(submitButton.disabled).toBe(true)
  })

  it('enables submit for a valid template option and navigates back after creation', async () => {
    newCollateralTemplateMock.mockResolvedValueOnce({
      data: {
        allowedCollateralTypes: [
          { id: 12, name: 'Gold' },
          { id: 15, name: 'Property' },
        ],
      },
    })
    createCollateralMock.mockResolvedValueOnce({ data: { resourceId: 99 } })

    renderAddCollateral([
      '/clients/1/loans-accounts/42/loan-collateral',
      '/clients/1/loans-accounts/42/actions/AddCollateral',
    ])

    await screen.findByRole('option', { name: 'Gold' })

    fireEvent.change(screen.getByLabelText('Collateral Type*'), {
      target: { value: '12' },
    })
    fireEvent.change(screen.getByPlaceholderText('Enter value'), {
      target: { value: '5000' },
    })
    fireEvent.change(screen.getByPlaceholderText('Enter description'), {
      target: { value: '24k gold bar' },
    })

    const submitButton = screen.getByRole('button', {
      name: 'Submit',
    }) as HTMLButtonElement
    expect(submitButton.disabled).toBe(false)

    fireEvent.click(submitButton)

    await waitFor(() => {
      expect(createCollateralMock).toHaveBeenCalledWith(42, {
        collateralTypeId: 12,
        value: 5000,
        description: '24k gold bar',
      })
    })
    await screen.findByText('Collateral tab')
  })

  it('shows submit error and stays on form when createCollateral fails', async () => {
    newCollateralTemplateMock.mockResolvedValueOnce({
      data: { allowedCollateralTypes: [{ id: 12, name: 'Gold' }] },
    })
    createCollateralMock.mockRejectedValueOnce({
      response: {
        data: { defaultUserMessage: 'Collateral rejected by server' },
      },
    })

    renderAddCollateral()

    await screen.findByRole('option', { name: 'Gold' })

    fireEvent.change(screen.getByLabelText('Collateral Type*'), {
      target: { value: '12' },
    })
    fireEvent.change(screen.getByPlaceholderText('Enter value'), {
      target: { value: '5000' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await screen.findByText('Collateral rejected by server')

    fireEvent.change(screen.getByPlaceholderText('Enter value'), {
      target: { value: '6000' },
    })

    expect(screen.queryByText('Collateral rejected by server')).toBeNull()
  })
})
