/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import EditOffices from '../EditOffices'

const {
  mockRetrieveOffices,
  mockRetrieveOffice,
  mockUpdateOffice,
  mockNavigate,
} = vi.hoisted(() => ({
  mockRetrieveOffices: vi.fn(),
  mockRetrieveOffice: vi.fn(),
  mockUpdateOffice: vi.fn(),
  mockNavigate: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: vi.fn(),
  OfficesApi: vi.fn().mockImplementation(function () {
    return {
      retrieveOffices: mockRetrieveOffices,
      retrieveOffice: mockRetrieveOffice,
      updateOffice: mockUpdateOffice,
    }
  }),
}))

vi.mock('react-router-dom', async () => {
  const actual =
    await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  }
})

const renderPage = (initialEntry = '/organization/offices/3/edit') =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/organization/offices/:id/edit"
          element={<EditOffices />}
        />
      </Routes>
    </MemoryRouter>
  )

describe('EditOffices', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows loading state while fetching office', () => {
    mockRetrieveOffices.mockImplementation(() => new Promise(() => {}))
    mockRetrieveOffice.mockImplementation(() => new Promise(() => {}))

    renderPage()

    expect(screen.getByText('Loading office...')).toBeTruthy()
  })

  it('shows load error with retry and keeps Submit disabled on failure', async () => {
    mockRetrieveOffices.mockRejectedValueOnce(new Error('Network error'))
    mockRetrieveOffice.mockRejectedValueOnce(new Error('Network error'))

    renderPage()

    expect(await screen.findByText('Failed to load office.')).toBeTruthy()
    expect(
      (screen.getByRole('button', { name: 'Submit' }) as HTMLButtonElement)
        .disabled
    ).toBe(true)

    mockRetrieveOffices.mockResolvedValueOnce({
      data: [{ id: 1, name: 'Head Office' }],
    })
    mockRetrieveOffice.mockResolvedValueOnce({
      data: {
        id: 3,
        name: 'Branch Office',
        parentId: 1,
        openingDate: [2024, 1, 15],
        externalId: 'OFF-3',
      },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    await waitFor(() => {
      expect(
        (screen.getByLabelText('Office Name*') as HTMLInputElement).value
      ).toBe('Branch Office')
    })
    expect(
      (screen.getByRole('button', { name: 'Submit' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  })

  it('rejects whitespace-only office name without calling updateOffice', async () => {
    mockRetrieveOffices.mockResolvedValueOnce({ data: [] })
    mockRetrieveOffice.mockResolvedValueOnce({
      data: {
        id: 3,
        name: 'Head Office',
        openingDate: [2024, 1, 15],
        externalId: 'OFF-3',
      },
    })

    renderPage()

    await waitFor(() => {
      expect(
        (screen.getByLabelText('Office Name*') as HTMLInputElement).value
      ).toBe('Head Office')
    })

    fireEvent.change(screen.getByLabelText('Office Name*'), {
      target: { value: '   ' },
    })
    fireEvent.submit(
      screen.getByRole('button', { name: 'Submit' }).closest('form')!
    )

    expect(
      await screen.findByText('Please fill all required fields.')
    ).toBeTruthy()
    expect(mockUpdateOffice).not.toHaveBeenCalled()
  })

  it('submits updated office and navigates to list on success', async () => {
    mockRetrieveOffices.mockResolvedValueOnce({ data: [] })
    mockRetrieveOffice.mockResolvedValueOnce({
      data: {
        id: 3,
        name: 'Head Office',
        openingDate: [2024, 1, 15],
        externalId: 'OFF-3',
      },
    })
    mockUpdateOffice.mockResolvedValueOnce({})

    renderPage()

    await waitFor(() => {
      expect(
        (screen.getByLabelText('Office Name*') as HTMLInputElement).value
      ).toBe('Head Office')
    })

    fireEvent.change(screen.getByLabelText('Office Name*'), {
      target: { value: '  Main Office  ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => {
      expect(mockUpdateOffice).toHaveBeenCalledWith(
        3,
        expect.objectContaining({
          name: 'Main Office',
          externalId: 'OFF-3',
        })
      )
    })
    expect(mockNavigate).toHaveBeenCalledWith('/organization/offices')
  })

  it('does not navigate when unmounted before update resolves', async () => {
    mockRetrieveOffices.mockResolvedValueOnce({ data: [] })
    mockRetrieveOffice.mockResolvedValueOnce({
      data: {
        id: 3,
        name: 'Head Office',
        openingDate: [2024, 1, 15],
        externalId: 'OFF-3',
      },
    })

    let resolveUpdate: () => void = () => {}
    mockUpdateOffice.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolveUpdate = resolve
        })
    )

    const { unmount } = renderPage()

    await waitFor(() => {
      expect(
        (screen.getByLabelText('Office Name*') as HTMLInputElement).value
      ).toBe('Head Office')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    unmount()
    resolveUpdate()

    await Promise.resolve()
    expect(mockNavigate).not.toHaveBeenCalled()
  })
})
