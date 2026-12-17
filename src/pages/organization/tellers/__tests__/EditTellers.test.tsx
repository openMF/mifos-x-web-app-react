/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { retrieveOfficesMock, findTellerMock, updateTellerMock } = vi.hoisted(
  () => ({
    retrieveOfficesMock: vi.fn(),
    findTellerMock: vi.fn(),
    updateTellerMock: vi.fn(),
  })
)

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  OfficesApi: class {
    retrieveOffices = retrieveOfficesMock
  },
  TellerCashManagementApi: class {
    findTeller = findTellerMock
    updateTeller = updateTellerMock
  },
}))

import EditTellers from '../EditTellers'

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/organization/tellers/5/edit']}>
      <Routes>
        <Route
          path="/organization/tellers/:id/edit"
          element={<EditTellers />}
        />
        <Route path="/organization/tellers" element={<p>Tellers list</p>} />
        <Route path="/other" element={<p>Other page</p>} />
      </Routes>
    </MemoryRouter>
  )

describe('EditTellers', () => {
  beforeEach(() => {
    vi.spyOn(window, 'alert').mockImplementation(() => {})
    retrieveOfficesMock.mockResolvedValue({
      data: [{ id: 1, name: 'Head Office' }],
    })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('pre-populates description from t.description and maps ACTIVE status to 300', async () => {
    findTellerMock.mockResolvedValue({
      data: {
        id: 5,
        name: 'Main Teller',
        officeId: 1,
        description: 'Handles daily cash deposits',
        startDate: [2024, 3, 10],
        endDate: [2025, 3, 10],
        status: 'ACTIVE',
      },
    })
    updateTellerMock.mockResolvedValue({ data: { resourceId: 5 } })

    renderPage()

    expect(await screen.findByDisplayValue('Main Teller')).toBeTruthy()
    expect(screen.getByDisplayValue('Handles daily cash deposits')).toBeTruthy()
    expect(
      screen.getByRole('combobox', { name: 'Status*' }).textContent
    ).toContain('Active')

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(await screen.findByText('Tellers list')).toBeTruthy()
    expect(updateTellerMock).toHaveBeenCalledWith(
      5,
      expect.objectContaining({
        name: 'Main Teller',
        officeId: 1,
        description: 'Handles daily cash deposits',
        startDate: '10 March 2024',
        endDate: '10 March 2025',
        status: 300,
        locale: 'en',
        dateFormat: 'dd MMMM yyyy',
      })
    )
  })

  it('maps INACTIVE status string to 400 and submits numeric 400', async () => {
    findTellerMock.mockResolvedValue({
      data: {
        id: 5,
        name: 'Secondary Teller',
        officeId: 1,
        description: 'Backup counter',
        startDate: '2024-04-01',
        status: 'INACTIVE',
      },
    })
    updateTellerMock.mockResolvedValue({ data: { resourceId: 5 } })

    renderPage()

    expect(await screen.findByDisplayValue('Backup counter')).toBeTruthy()
    expect(
      screen.getByRole('combobox', { name: 'Status*' }).textContent
    ).toContain('Inactive')

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(await screen.findByText('Tellers list')).toBeTruthy()
    expect(updateTellerMock).toHaveBeenCalledWith(
      5,
      expect.objectContaining({
        description: 'Backup counter',
        status: 400,
      })
    )
  })

  it('supports numeric status values (300 / 400) returned by the API', async () => {
    findTellerMock.mockResolvedValue({
      data: {
        id: 5,
        name: 'Numeric Teller',
        officeId: 1,
        description: 'Numeric status teller',
        startDate: [2024, 5, 1],
        status: 400,
      },
    })
    updateTellerMock.mockResolvedValue({ data: { resourceId: 5 } })

    renderPage()

    expect(
      await screen.findByDisplayValue('Numeric status teller')
    ).toBeTruthy()
    expect(
      screen.getByRole('combobox', { name: 'Status*' }).textContent
    ).toContain('Inactive')

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(await screen.findByText('Tellers list')).toBeTruthy()
    expect(updateTellerMock).toHaveBeenCalledWith(
      5,
      expect.objectContaining({
        status: 400,
      })
    )
  })

  it('preserves PENDING status (100) on description-only edit', async () => {
    findTellerMock.mockResolvedValue({
      data: {
        id: 5,
        name: 'Pending Teller',
        officeId: 1,
        description: 'Initial description',
        startDate: '2024-06-01',
        status: 'PENDING',
      },
    })
    updateTellerMock.mockResolvedValue({ data: { resourceId: 5 } })

    renderPage()

    const descInput = await screen.findByDisplayValue('Initial description')
    expect(
      screen.getByRole('combobox', { name: 'Status*' }).textContent
    ).toContain('Pending')

    fireEvent.change(descInput, { target: { value: 'Updated description' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(await screen.findByText('Tellers list')).toBeTruthy()
    expect(updateTellerMock).toHaveBeenCalledWith(
      5,
      expect.objectContaining({
        description: 'Updated description',
        status: 100,
      })
    )
  })

  it('preserves CLOSED status (600) on description-only edit', async () => {
    findTellerMock.mockResolvedValue({
      data: {
        id: 5,
        name: 'Closed Teller',
        officeId: 1,
        description: 'Old branch counter',
        startDate: '2024-06-01',
        status: 'CLOSED',
      },
    })
    updateTellerMock.mockResolvedValue({ data: { resourceId: 5 } })

    renderPage()

    const descInput = await screen.findByDisplayValue('Old branch counter')
    expect(
      screen.getByRole('combobox', { name: 'Status*' }).textContent
    ).toContain('Closed')

    fireEvent.change(descInput, { target: { value: 'Archived counter' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(await screen.findByText('Tellers list')).toBeTruthy()
    expect(updateTellerMock).toHaveBeenCalledWith(
      5,
      expect.objectContaining({
        description: 'Archived counter',
        status: 600,
      })
    )
  })

  it('blocks submission for unsupported status until a supported status is selected', async () => {
    findTellerMock.mockResolvedValue({
      data: {
        id: 5,
        name: 'Invalid Teller',
        officeId: 1,
        description: 'Needs review',
        startDate: '2024-06-01',
        status: 'INVALID',
      },
    })

    renderPage()

    await screen.findByDisplayValue('Needs review')
    expect(
      screen.getByText(/Unsupported teller status \(INVALID\)/i)
    ).toBeTruthy()

    const submit = screen.getByRole('button', {
      name: 'Submit',
    }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)
  })

  it('shows a load error with retry and keeps Submit disabled until retry succeeds', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    findTellerMock
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        data: {
          id: 5,
          name: 'Main Teller',
          officeId: 1,
          description: 'Front desk teller',
          startDate: [2026, 3, 1],
          status: 'ACTIVE',
        },
      })

    renderPage()

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Failed to load teller details')
    expect(errorSpy).toHaveBeenCalled()

    const submit = screen.getByRole('button', {
      name: 'Submit',
    }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)
    fireEvent.click(submit)
    expect(updateTellerMock).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    await vi.waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull()
      expect(submit.disabled).toBe(false)
    })
  })

  it('ignores update completion after unmount', async () => {
    findTellerMock.mockResolvedValue({
      data: {
        id: 5,
        name: 'Main Teller',
        officeId: 1,
        description: 'Cash counter',
        startDate: '2024-03-10',
        status: 'ACTIVE',
      },
    })

    let resolveUpdate!: (value: unknown) => void
    updateTellerMock.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveUpdate = resolve
        })
    )

    const { unmount } = renderPage()

    await screen.findByDisplayValue('Cash counter')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    unmount()
    resolveUpdate({ data: { resourceId: 5 } })
    await Promise.resolve()

    expect(window.alert).not.toHaveBeenCalled()
  })
})
