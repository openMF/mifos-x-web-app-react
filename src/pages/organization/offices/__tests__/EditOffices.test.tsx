/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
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

  it('shows loading state while fetching office and keeps Cancel available', () => {
    mockRetrieveOffices.mockImplementation(() => new Promise(() => {}))
    mockRetrieveOffice.mockImplementation(() => new Promise(() => {}))

    renderPage()

    expect(screen.getByText('Loading office...')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(mockNavigate).toHaveBeenCalledWith('/organization/offices')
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
    await act(async () => {
      resolveUpdate()
      await Promise.resolve()
    })

    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it('shows invalid office ID error without calling API for non-numeric or non-positive IDs', async () => {
    renderPage('/organization/offices/abc/edit')

    expect(await screen.findByText('Invalid office ID.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
    expect(
      (screen.getByRole('button', { name: 'Submit' }) as HTMLButtonElement)
        .disabled
    ).toBe(true)
    expect(mockRetrieveOffices).not.toHaveBeenCalled()
    expect(mockRetrieveOffice).not.toHaveBeenCalled()
  })

  it('rejects malformed scientific notation route ID', async () => {
    renderPage('/organization/offices/1e2/edit')

    expect(await screen.findByText('Invalid office ID.')).toBeTruthy()
    expect(mockRetrieveOffices).not.toHaveBeenCalled()
    expect(mockRetrieveOffice).not.toHaveBeenCalled()
  })

  it('shows inline error banner when updateOffice fails', async () => {
    mockRetrieveOffices.mockResolvedValueOnce({ data: [] })
    mockRetrieveOffice.mockResolvedValueOnce({
      data: {
        id: 3,
        name: 'Head Office',
        openingDate: [2024, 1, 15],
        externalId: 'OFF-3',
      },
    })
    mockUpdateOffice.mockRejectedValueOnce(new Error('Update failed'))

    renderPage()

    await waitFor(() => {
      expect(
        (screen.getByLabelText('Office Name*') as HTMLInputElement).value
      ).toBe('Head Office')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(await screen.findByText('Failed to update office.')).toBeTruthy()
    expect(mockNavigate).not.toHaveBeenCalled()
    expect(
      (screen.getByRole('button', { name: 'Submit' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  })

  it('shows invalid date error when opening date cannot be parsed', async () => {
    mockRetrieveOffices.mockResolvedValueOnce({ data: [] })
    mockRetrieveOffice.mockResolvedValueOnce({
      data: {
        id: 3,
        name: 'Head Office',
        openingDate: [0, 0, 0],
        externalId: 'OFF-3',
      },
    })

    renderPage()

    await waitFor(() => {
      expect(
        (screen.getByLabelText('Office Name*') as HTMLInputElement).value
      ).toBe('Head Office')
    })

    fireEvent.submit(
      screen.getByRole('button', { name: 'Submit' }).closest('form')!
    )

    expect(
      await screen.findByText('Please enter a valid opening date.')
    ).toBeTruthy()
    expect(mockUpdateOffice).not.toHaveBeenCalled()
  })

  it('ignores stale fetch response when route ID changes', async () => {
    let resolveFirst: (val: unknown) => void = () => {}
    let resolveFirstList: (val: unknown) => void = () => {}

    mockRetrieveOffices
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveFirstList = resolve
          })
      )
      .mockResolvedValueOnce({
        data: [{ id: 1, name: 'Head Office' }],
      })

    mockRetrieveOffice
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveFirst = resolve
          })
      )
      .mockResolvedValueOnce({
        data: {
          id: 4,
          name: 'Second Office',
          parentId: 1,
          openingDate: [2024, 2, 1],
          externalId: 'OFF-4',
        },
      })

    const { Link } = await import('react-router-dom')
    render(
      <MemoryRouter initialEntries={['/organization/offices/3/edit']}>
        <Link to="/organization/offices/4/edit">Go to 4</Link>
        <Routes>
          <Route
            path="/organization/offices/:id/edit"
            element={<EditOffices />}
          />
        </Routes>
      </MemoryRouter>
    )

    expect(screen.getByText('Loading office...')).toBeTruthy()

    // Navigate to office 4 while office 3 is still pending
    fireEvent.click(screen.getByText('Go to 4'))

    await waitFor(() => {
      expect(
        (screen.getByLabelText('Office Name*') as HTMLInputElement).value
      ).toBe('Second Office')
    })

    // Resolve stale response for office 3 and flush promise handling
    await act(async () => {
      resolveFirstList({ data: [] })
      resolveFirst({
        data: {
          id: 3,
          name: 'Stale First Office',
          openingDate: [2024, 1, 15],
          externalId: 'OFF-3',
        },
      })
      await Promise.resolve()
    })

    expect(
      (screen.getByLabelText('Office Name*') as HTMLInputElement).value
    ).toBe('Second Office')
  })

  it('disables Parent Office select while submitting and excludes current office', async () => {
    mockRetrieveOffices.mockResolvedValueOnce({
      data: [
        { id: 1, name: 'Head Office' },
        { id: 3, name: 'Branch Office' },
      ],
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

    let resolveUpdate: () => void = () => {}
    mockUpdateOffice.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolveUpdate = resolve
        })
    )

    renderPage()

    await waitFor(() => {
      expect(
        (screen.getByLabelText('Office Name*') as HTMLInputElement).value
      ).toBe('Branch Office')
    })

    const parentTrigger = screen.getByLabelText('Parent Office*')
    expect((parentTrigger as HTMLButtonElement).disabled).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => {
      expect((parentTrigger as HTMLButtonElement).disabled).toBe(true)
    })

    resolveUpdate()
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/organization/offices')
    })
  })
})
