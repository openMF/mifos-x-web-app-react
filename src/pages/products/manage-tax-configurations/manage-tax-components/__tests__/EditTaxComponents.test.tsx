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

const { retrieveMock, updateMock } = vi.hoisted(() => ({
  retrieveMock: vi.fn(),
  updateMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  TaxComponentsApi: class {
    retrieveTaxComponent = retrieveMock
    updateTaxCompoent = updateMock
  },
}))
vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))

import EditTaxComponents from '../EditTaxComponenets'

const format = { locale: 'en', dateFormat: 'dd MMMM yyyy' }

/** Opens the component, changes the given fields and submits */
const submitChanges = async (changes: Record<string, string>) => {
  render(
    <MemoryRouter
      initialEntries={['/products/tax-configurations/tax-components/7/edit']}
    >
      <Routes>
        <Route
          path="/products/tax-configurations/tax-components/:id/edit"
          element={<EditTaxComponents />}
        />
        <Route
          path="/products/tax-configurations/tax-components/:id"
          element={<div>Tax component view</div>}
        />
      </Routes>
    </MemoryRouter>
  )
  await screen.findByDisplayValue('VAT')
  for (const [label, value] of Object.entries(changes)) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  }
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
}

describe('EditTaxComponents', () => {
  beforeEach(() => {
    retrieveMock.mockResolvedValue({
      data: { id: 7, name: 'VAT', percentage: 10, startDate: '2026-12-01' },
    })
    updateMock.mockResolvedValue({ data: {} })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it.each([
    ['only a new name', { 'Name*': 'GST' }, { name: 'GST' }],
    [
      'a new percentage with the start date shown',
      { 'Percentage*': '12.5' },
      { percentage: 12.5, startDate: '01 December 2026' },
    ],
    [
      'only a new start date',
      { 'Start Date*': '2027-02-01' },
      { startDate: '01 February 2027' },
    ],
    ['no fields when nothing changed', {}, {}],
  ])('sends %s', async (_case, changes, sent) => {
    await submitChanges(changes)

    expect(await screen.findByText('Tax component view')).toBeTruthy()
    expect(updateMock).toHaveBeenCalledTimes(1)
    expect(updateMock).toHaveBeenCalledWith(7, { ...sent, ...format })
  })

  it("shows Fineract's message and clears it on the next submit", async () => {
    const message = 'The parameter `startDate` must be greater than today'
    updateMock.mockRejectedValueOnce({
      response: { data: { errors: [{ defaultUserMessage: message }] } },
    })
    await submitChanges({ 'Percentage*': '12' })

    expect((await screen.findByRole('alert')).textContent).toBe(message)
    expect(screen.queryByText('Tax component view')).toBeNull()

    updateMock.mockReturnValueOnce(new Promise(() => {}))
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  it('shows a general message when Fineract sends none', async () => {
    updateMock.mockRejectedValueOnce(new Error('Network Error'))
    await submitChanges({ 'Name*': 'GST' })

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Failed to update the tax component.'
    )
  })
})
