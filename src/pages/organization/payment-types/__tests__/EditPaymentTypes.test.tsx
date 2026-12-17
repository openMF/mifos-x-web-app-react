/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import EditPaymentTypes from '../EditPaymentTypes'

const { mockRetrieveOnePaymentType, mockUpdatePaymentType, mockNavigate } =
  vi.hoisted(() => ({
    mockRetrieveOnePaymentType: vi.fn(),
    mockUpdatePaymentType: vi.fn(),
    mockNavigate: vi.fn(),
  }))

vi.mock('@/fineract-api', () => ({
  Configuration: vi.fn(),
  PaymentTypeApi: vi.fn().mockImplementation(function () {
    return {
      retrieveOnePaymentType: mockRetrieveOnePaymentType,
      updatePaymentType: mockUpdatePaymentType,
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

const renderPage = (initialEntry = '/organization/payment-types/12/edit') =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/organization/payment-types/:id/edit"
          element={<EditPaymentTypes />}
        />
      </Routes>
    </MemoryRouter>
  )

describe('EditPaymentTypes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows loading state while fetching payment type', () => {
    mockRetrieveOnePaymentType.mockImplementation(() => new Promise(() => {}))

    renderPage()

    expect(screen.getByText('Loading payment type...')).toBeTruthy()
  })

  it('shows load error with retry and keeps Submit disabled on failure', async () => {
    mockRetrieveOnePaymentType.mockRejectedValueOnce(new Error('Network error'))

    renderPage()

    expect(await screen.findByText('Failed to load payment type.')).toBeTruthy()
    expect(
      (screen.getByRole('button', { name: 'Submit' }) as HTMLButtonElement)
        .disabled
    ).toBe(true)

    mockRetrieveOnePaymentType.mockResolvedValueOnce({
      data: {
        id: 12,
        name: 'Cash',
        description: 'Cash payment',
        isCashPayment: true,
        position: 2,
        isSystemDefined: false,
      },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    await waitFor(() => {
      expect(
        (screen.getByLabelText('Payment Type*') as HTMLInputElement).value
      ).toBe('Cash')
    })
    expect(
      (screen.getByRole('button', { name: 'Submit' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  })

  it('rejects invalid or unsafe integer positions without calling updatePaymentType', async () => {
    mockRetrieveOnePaymentType.mockResolvedValueOnce({
      data: {
        id: 12,
        name: 'Cash',
        description: 'Cash payment',
        isCashPayment: true,
        position: 2,
        isSystemDefined: false,
      },
    })

    renderPage()

    await waitFor(() => {
      expect(
        (screen.getByLabelText('Payment Type*') as HTMLInputElement).value
      ).toBe('Cash')
    })

    fireEvent.change(screen.getByLabelText('Position*'), {
      target: { value: '1.5' },
    })
    fireEvent.submit(
      screen.getByRole('button', { name: 'Submit' }).closest('form')!
    )

    expect(
      await screen.findByText('Position must be a positive whole number.')
    ).toBeTruthy()
    expect(mockUpdatePaymentType).not.toHaveBeenCalled()
  })

  it('submits updated payment type and navigates to list on success', async () => {
    mockRetrieveOnePaymentType.mockResolvedValueOnce({
      data: {
        id: 12,
        name: 'Cash',
        description: 'Cash payment',
        isCashPayment: false,
        position: 2,
        isSystemDefined: false,
      },
    })
    mockUpdatePaymentType.mockResolvedValueOnce({})

    renderPage()

    await waitFor(() => {
      expect(
        (screen.getByLabelText('Payment Type*') as HTMLInputElement).value
      ).toBe('Cash')
    })

    fireEvent.change(screen.getByLabelText('Payment Type*'), {
      target: { value: '  Mobile Money  ' },
    })
    fireEvent.change(screen.getByLabelText('Position*'), {
      target: { value: '3' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => {
      expect(mockUpdatePaymentType).toHaveBeenCalledWith(12, {
        name: 'Mobile Money',
        description: 'Cash payment',
        isCashPayment: false,
        position: 3,
      })
    })
    expect(mockNavigate).toHaveBeenCalledWith('/organization/payment-types')
  })

  it('does not navigate when unmounted before update resolves', async () => {
    mockRetrieveOnePaymentType.mockResolvedValueOnce({
      data: {
        id: 12,
        name: 'Cash',
        description: 'Cash payment',
        isCashPayment: false,
        position: 2,
        isSystemDefined: false,
      },
    })

    let resolveUpdate: () => void = () => {}
    mockUpdatePaymentType.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolveUpdate = resolve
        })
    )

    const { unmount } = renderPage()

    await waitFor(() => {
      expect(
        (screen.getByLabelText('Payment Type*') as HTMLInputElement).value
      ).toBe('Cash')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    unmount()
    resolveUpdate()

    await Promise.resolve()
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it('shows invalid ID error without calling API and keeps Submit disabled', async () => {
    renderPage('/organization/payment-types/abc/edit')

    expect(await screen.findByText('Invalid payment type ID.')).toBeTruthy()
    expect(mockRetrieveOnePaymentType).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
    expect(
      (screen.getByRole('button', { name: 'Submit' }) as HTMLButtonElement)
        .disabled
    ).toBe(true)
  })

  it('shows inline error and re-enables Submit when update fails', async () => {
    mockRetrieveOnePaymentType.mockResolvedValueOnce({
      data: {
        id: 12,
        name: 'Cash',
        description: 'Cash payment',
        isCashPayment: false,
        position: 2,
        isSystemDefined: false,
      },
    })
    mockUpdatePaymentType.mockRejectedValueOnce(new Error('Server error'))

    renderPage()

    await waitFor(() => {
      expect(
        (screen.getByLabelText('Payment Type*') as HTMLInputElement).value
      ).toBe('Cash')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(
      await screen.findByText('Failed to update payment type.')
    ).toBeTruthy()
    expect(
      (screen.getByRole('button', { name: 'Submit' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it('resets submitting state and ignores stale update completion on route ID change', async () => {
    mockRetrieveOnePaymentType
      .mockResolvedValueOnce({
        data: {
          id: 12,
          name: 'Cash',
          description: 'Cash payment',
          isCashPayment: false,
          position: 2,
          isSystemDefined: false,
        },
      })
      .mockResolvedValueOnce({
        data: {
          id: 13,
          name: 'Card',
          description: 'Card payment',
          isCashPayment: false,
          position: 3,
          isSystemDefined: false,
        },
      })

    let resolveStaleUpdate: () => void = () => {}
    mockUpdatePaymentType.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolveStaleUpdate = resolve
        })
    )

    render(
      <MemoryRouter initialEntries={['/organization/payment-types/12/edit']}>
        <Link to="/organization/payment-types/13/edit">Switch to 13</Link>
        <Routes>
          <Route
            path="/organization/payment-types/:id/edit"
            element={<EditPaymentTypes />}
          />
        </Routes>
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(
        (screen.getByLabelText('Payment Type*') as HTMLInputElement).value
      ).toBe('Cash')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(
      (
        screen.getByRole('button', {
          name: 'Submitting...',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true)

    fireEvent.click(screen.getByRole('link', { name: 'Switch to 13' }))

    await waitFor(() => {
      expect(
        (screen.getByLabelText('Payment Type*') as HTMLInputElement).value
      ).toBe('Card')
    })
    expect(
      (screen.getByRole('button', { name: 'Submit' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)

    resolveStaleUpdate()
    await Promise.resolve()

    expect(mockNavigate).not.toHaveBeenCalled()
    expect(
      (screen.getByLabelText('Payment Type*') as HTMLInputElement).value
    ).toBe('Card')
  })
})
