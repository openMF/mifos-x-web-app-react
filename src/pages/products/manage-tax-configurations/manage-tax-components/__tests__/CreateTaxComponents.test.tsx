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
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { templateMock, createMock } = vi.hoisted(() => ({
  templateMock: vi.fn(),
  createMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  TaxComponentsApi: class {
    retrieveTemplate21 = templateMock
    createTaxComponent = createMock
  },
  DataTablesApi: class {},
}))
vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))

// The Radix select does not open in jsdom, so a native select stands in for it.
vi.mock('@/components/custom/select/AppSelect', () => ({
  default: ({
    selectLabel,
    selectValue,
    selectOnChange,
    selectOptions,
  }: {
    selectLabel: string
    selectValue: string
    selectOnChange: (value: string) => void
    selectOptions: { id: number | string; name: string }[]
  }) => (
    <select
      aria-label={selectLabel}
      value={selectValue}
      onChange={e => selectOnChange(e.target.value)}
    >
      <option value="" />
      {selectOptions.map(option => (
        <option key={option.id} value={option.id.toString()}>
          {option.name}
        </option>
      ))}
    </select>
  ),
}))

import CreateTaxComponents from '../CreateTaxComponents'

const renderPage = () =>
  render(
    <MemoryRouter
      initialEntries={['/products/tax-configurations/tax-components/create']}
    >
      <Routes>
        <Route
          path="/products/tax-configurations/tax-components/create"
          element={<CreateTaxComponents />}
        />
        <Route
          path="/products/tax-configurations/tax-components/:id"
          element={<div>Tax component view</div>}
        />
      </Routes>
    </MemoryRouter>
  )

describe('CreateTaxComponents', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    templateMock.mockResolvedValue({
      data: {
        glAccountTypeOptions: [
          { id: 1, value: 'ASSET' },
          { id: 2, value: 'LIABILITY' },
        ],
        glAccountOptions: {
          liabilityAccountOptions: [
            { id: 7, name: 'Tax Payable', glCode: '2001' },
          ],
        },
      },
    })
    createMock.mockResolvedValue({ data: { resourceId: 12 } })
  })

  afterEach(() => {
    cleanup()
  })

  it('keeps Submit disabled until the required fields are set', async () => {
    renderPage()
    const submit = screen.getByRole('button', { name: 'Submit' })
    expect(submit).toHaveProperty('disabled', true)

    fireEvent.change(screen.getByLabelText('Name*'), {
      target: { value: 'VAT' },
    })
    fireEvent.change(screen.getByLabelText('Percentage*'), {
      target: { value: '150' },
    })
    fireEvent.change(screen.getByLabelText('Start Date*'), {
      target: { value: '2026-01-05' },
    })
    expect(submit).toHaveProperty('disabled', true)

    fireEvent.change(screen.getByLabelText('Percentage*'), {
      target: { value: '15' },
    })
    expect(submit).toHaveProperty('disabled', false)

    await screen.findAllByRole('option', { name: 'LIABILITY' })
    fireEvent.change(screen.getByLabelText('Credit Account Type'), {
      target: { value: '2' },
    })
    expect(submit).toHaveProperty('disabled', true)

    // Clearing the account type makes the form valid again
    fireEvent.click(
      screen.getByRole('button', { name: 'Clear credit account' })
    )
    expect(submit).toHaveProperty('disabled', false)
  })

  it('creates the tax component and opens its view page', async () => {
    renderPage()
    await screen.findAllByRole('option', { name: 'LIABILITY' })

    fireEvent.change(screen.getByLabelText('Name*'), {
      target: { value: 'VAT' },
    })
    fireEvent.change(screen.getByLabelText('Percentage*'), {
      target: { value: '15' },
    })
    fireEvent.change(screen.getByLabelText('Credit Account Type'), {
      target: { value: '2' },
    })
    fireEvent.change(screen.getByLabelText('Credit Account*'), {
      target: { value: '7' },
    })
    fireEvent.change(screen.getByLabelText('Start Date*'), {
      target: { value: '2026-01-05' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => {
      expect(createMock).toHaveBeenCalledWith({
        name: 'VAT',
        percentage: 15,
        creditAccountType: 2,
        creditAccountId: 7,
        startDate: '2026-01-05',
        locale: 'en',
        dateFormat: 'yyyy-MM-dd',
      })
    })
    await screen.findByText('Tax component view')
  })

  it('shows the API error when saving fails', async () => {
    createMock.mockRejectedValue({
      response: { data: { errors: [{ defaultUserMessage: 'Bad account' }] } },
    })
    renderPage()

    fireEvent.change(screen.getByLabelText('Name*'), {
      target: { value: 'VAT' },
    })
    fireEvent.change(screen.getByLabelText('Percentage*'), {
      target: { value: '15' },
    })
    fireEvent.change(screen.getByLabelText('Start Date*'), {
      target: { value: '2026-01-05' },
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect((await screen.findByRole('alert')).textContent).toBe('Bad account')
  })
})
