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

const { templateMock, createMock, retrieveMock, updateMock } = vi.hoisted(
  () => ({
    templateMock: vi.fn(),
    createMock: vi.fn(),
    retrieveMock: vi.fn(),
    updateMock: vi.fn(),
  })
)

vi.mock('@/fineract-api', () => ({
  TaxGroupApi: class {
    retrieveTemplate22 = templateMock
    createTaxGroup = createMock
    retrieveTaxGroup = retrieveMock
    updateTaxGroup = updateMock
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

import CreateTaxGroups from '../CreateTaxGroups'
import EditTaxGroups from '../EditTaxGroups'

const taxComponents = [
  { id: 3, name: 'VAT' },
  { id: 4, name: 'Service Tax' },
]

describe('CreateTaxGroups', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    templateMock.mockResolvedValue({ data: { taxComponents } })
    createMock.mockResolvedValue({ data: { resourceId: 9 } })
  })

  afterEach(() => {
    cleanup()
  })

  it('creates the tax group with its components and opens its view page', async () => {
    render(
      <MemoryRouter
        initialEntries={['/products/tax-configurations/tax-groups/create']}
      >
        <Routes>
          <Route
            path="/products/tax-configurations/tax-groups/create"
            element={<CreateTaxGroups />}
          />
          <Route
            path="/products/tax-configurations/tax-groups/:id"
            element={<div>Tax group view</div>}
          />
        </Routes>
      </MemoryRouter>
    )
    await waitFor(() => expect(templateMock).toHaveBeenCalled())

    const submit = screen.getByRole('button', { name: 'Submit' })
    fireEvent.change(screen.getByLabelText('Name*'), {
      target: { value: 'GST' },
    })
    expect(submit).toHaveProperty('disabled', true)

    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[1])
    await screen.findByRole('option', { name: 'VAT' })
    fireEvent.change(screen.getByLabelText('Tax Component*'), {
      target: { value: '3' },
    })
    fireEvent.change(screen.getByLabelText('Start Date'), {
      target: { value: '2026-02-01' },
    })
    fireEvent.click(submit)

    await waitFor(() => {
      expect(createMock).toHaveBeenCalledWith({
        name: 'GST',
        taxComponents: [{ taxComponentId: 3, startDate: '2026-02-01' }],
        locale: 'en',
        dateFormat: 'yyyy-MM-dd',
      })
    })
    await screen.findByText('Tax group view')
  })
})

describe('EditTaxGroups', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    retrieveMock.mockResolvedValue({
      data: {
        id: 9,
        name: 'GST',
        taxAssociations: [
          {
            id: 21,
            startDate: [2026, 1, 1],
            taxComponent: { id: 3, name: 'VAT' },
          },
        ],
        taxComponents,
      },
    })
    updateMock.mockResolvedValue({ data: {} })
  })

  afterEach(() => {
    cleanup()
  })

  it('ends an existing component, adds a new one and saves the group', async () => {
    render(
      <MemoryRouter
        initialEntries={['/products/tax-configurations/tax-groups/9/edit']}
      >
        <Routes>
          <Route
            path="/products/tax-configurations/tax-groups/:id/edit"
            element={<EditTaxGroups />}
          />
          <Route
            path="/products/tax-configurations/tax-groups/:id"
            element={<div>Tax group view</div>}
          />
        </Routes>
      </MemoryRouter>
    )

    fireEvent.change(await screen.findByLabelText('Name*'), {
      target: { value: 'GST 2026' },
    })
    expect(retrieveMock).toHaveBeenCalledWith(9, {
      params: { template: true },
    })

    fireEvent.change(screen.getByLabelText('End Date'), {
      target: { value: '2026-06-30' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    fireEvent.change(screen.getByLabelText('Tax Component*'), {
      target: { value: '4' },
    })
    fireEvent.change(
      screen.getByLabelText('Start Date', { selector: 'input[type="date"]' }),
      {
        target: { value: '2026-07-01' },
      }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(9, {
        name: 'GST 2026',
        taxComponents: [
          { id: 21, taxComponentId: 3, endDate: '2026-06-30' },
          { taxComponentId: 4, startDate: '2026-07-01' },
        ],
        locale: 'en',
        dateFormat: 'yyyy-MM-dd',
      })
    })
    await screen.findByText('Tax group view')
  })
})
