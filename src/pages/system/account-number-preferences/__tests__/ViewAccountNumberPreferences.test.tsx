/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
  type NavigateFunction,
} from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { retrieveOneMock, deleteMock } = vi.hoisted(() => ({
  retrieveOneMock: vi.fn(),
  deleteMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  AccountNumberFormatApi: class {
    retrieveOne = retrieveOneMock
    _delete = deleteMock
  },
}))

import ViewAccountNumberPreferences from '../ViewAccountNumberPreferences'

function CurrentPath() {
  return <div data-testid="current-path">{useLocation().pathname}</div>
}

function renderView(
  initialEntry = '/system/account-number-preferences/42',
  onNavigateReady?: (nav: NavigateFunction) => void
) {
  function Harness() {
    const navigate = useNavigate()
    onNavigateReady?.(navigate)
    return (
      <>
        <CurrentPath />
        <Routes>
          <Route
            path="/system/account-number-preferences"
            element={<div>Account Number Preferences list</div>}
          />
          <Route
            path="/system/account-number-preferences/:id"
            element={<ViewAccountNumberPreferences />}
          />
          <Route
            path="/system/account-number-preferences/:id/edit"
            element={<div>Edit preference</div>}
          />
          <Route path="/other" element={<div>Other page</div>} />
        </Routes>
      </>
    )
  }

  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Harness />
    </MemoryRouter>
  )
}

describe('ViewAccountNumberPreferences', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('shows a loading state and disables Edit and Delete while fetching', async () => {
    let resolveFetch: (val: unknown) => void = () => {}
    retrieveOneMock.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveFetch = resolve
        })
    )

    renderView()

    expect(
      screen.getByText('Loading account number preference details...')
    ).toBeTruthy()
    expect(
      (screen.getByRole('button', { name: /Edit/ }) as HTMLButtonElement)
        .disabled
    ).toBe(true)
    expect(
      (screen.getByRole('button', { name: /Delete/ }) as HTMLButtonElement)
        .disabled
    ).toBe(true)

    await act(async () => {
      resolveFetch({
        data: {
          id: 42,
          accountType: { id: 1, value: 'CLIENT' },
          prefixType: { id: 1, value: 'OFFICE_NAME' },
        },
      })
    })

    expect(await screen.findByText('CLIENT')).toBeTruthy()
    expect(screen.getByText('OFFICE_NAME')).toBeTruthy()
    expect(
      (screen.getByRole('button', { name: /Edit/ }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
    expect(
      (screen.getByRole('button', { name: /Delete/ }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  })

  it('displays retrieval error with retry and keeps Edit and Delete disabled on failure', async () => {
    retrieveOneMock
      .mockRejectedValueOnce({
        response: { data: { defaultUserMessage: 'Preference not found' } },
      })
      .mockResolvedValueOnce({
        data: {
          id: 42,
          accountType: { id: 1, value: 'LOAN' },
          prefixType: { id: 2, value: 'LOAN_PRODUCT_SHORT_NAME' },
        },
      })

    renderView()

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Preference not found')
    expect(
      (screen.getByRole('button', { name: /Edit/ }) as HTMLButtonElement)
        .disabled
    ).toBe(true)
    expect(
      (screen.getByRole('button', { name: /Delete/ }) as HTMLButtonElement)
        .disabled
    ).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('LOAN')).toBeTruthy()
    expect(screen.getByText('LOAN_PRODUCT_SHORT_NAME')).toBeTruthy()
    expect(retrieveOneMock).toHaveBeenCalledTimes(2)
  })

  it('deletes the preference with loading state and navigates to the list on confirm', async () => {
    retrieveOneMock.mockResolvedValue({
      data: {
        id: 42,
        accountType: { id: 1, value: 'CLIENT' },
        prefixType: { id: 1, value: 'OFFICE_NAME' },
      },
    })

    let resolveDelete: () => void = () => {}
    deleteMock.mockImplementation(
      () =>
        new Promise<void>(resolve => {
          resolveDelete = resolve
        })
    )

    renderView()

    await screen.findByText('CLIENT')
    fireEvent.click(screen.getByRole('button', { name: /Delete/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    expect(deleteMock).toHaveBeenCalledWith(42)
    expect(
      (screen.getByRole('button', { name: 'Deleting...' }) as HTMLButtonElement)
        .disabled
    ).toBe(true)
    expect(
      (screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement)
        .disabled
    ).toBe(true)

    await act(async () => {
      resolveDelete()
    })

    await waitFor(() => {
      expect(screen.getByTestId('current-path').textContent).toBe(
        '/system/account-number-preferences'
      )
    })
  })

  it('displays an error alert and allows recovery when deletion fails', async () => {
    retrieveOneMock.mockResolvedValue({
      data: {
        id: 42,
        accountType: { id: 1, value: 'CLIENT' },
        prefixType: { id: 1, value: 'OFFICE_NAME' },
      },
    })
    deleteMock
      .mockRejectedValueOnce({
        response: {
          data: {
            errors: [{ defaultUserMessage: 'Cannot delete active format' }],
          },
        },
      })
      .mockResolvedValueOnce({})

    renderView()

    await screen.findByText('CLIENT')
    fireEvent.click(screen.getByRole('button', { name: /Delete/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Cannot delete active format')
    expect(
      (screen.getByRole('button', { name: /Delete/ }) as HTMLButtonElement)
        .disabled
    ).toBe(false)

    // User can retry deletion
    fireEvent.click(screen.getByRole('button', { name: /Delete/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => {
      expect(screen.getByTestId('current-path').textContent).toBe(
        '/system/account-number-preferences'
      )
    })
    expect(deleteMock).toHaveBeenCalledTimes(2)
  })

  it('clears previous preference and ignores stale responses when route id changes', async () => {
    let resolveFirst: (val: unknown) => void = () => {}
    retrieveOneMock.mockImplementation((id: number) => {
      if (id === 1) {
        return new Promise(resolve => {
          resolveFirst = resolve
        })
      }
      return Promise.resolve({
        data: {
          id: 2,
          accountType: { id: 2, value: 'SAVINGS' },
          prefixType: { id: 3, value: 'OFFICE_NAME' },
        },
      })
    })

    let navigateTo: NavigateFunction = () => {}
    renderView('/system/account-number-preferences/1', nav => {
      navigateTo = nav
    })

    act(() => {
      navigateTo('/system/account-number-preferences/2')
    })

    expect(await screen.findByText('SAVINGS')).toBeTruthy()

    await act(async () => {
      resolveFirst({
        data: {
          id: 1,
          accountType: { id: 1, value: 'CLIENT' },
          prefixType: { id: 1, value: 'PREFIX_1' },
        },
      })
    })

    expect(screen.queryByText('CLIENT')).toBeNull()
    expect(screen.getByText('SAVINGS')).toBeTruthy()
  })

  it('does not navigate when unmounted before deletion completes', async () => {
    retrieveOneMock.mockResolvedValue({
      data: {
        id: 42,
        accountType: { id: 1, value: 'CLIENT' },
        prefixType: { id: 1, value: 'OFFICE_NAME' },
      },
    })

    let resolveDelete: () => void = () => {}
    deleteMock.mockImplementation(
      () =>
        new Promise<void>(resolve => {
          resolveDelete = resolve
        })
    )

    let navigateTo: NavigateFunction = () => {}
    renderView('/system/account-number-preferences/42', nav => {
      navigateTo = nav
    })

    await screen.findByText('CLIENT')
    fireEvent.click(screen.getByRole('button', { name: /Delete/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    act(() => {
      navigateTo('/other')
    })
    expect(screen.getByTestId('current-path').textContent).toBe('/other')

    await act(async () => {
      resolveDelete()
    })

    expect(screen.getByTestId('current-path').textContent).toBe('/other')
  })

  it('ignores stale deletion failure after navigating away and back to the same id', async () => {
    retrieveOneMock.mockResolvedValue({
      data: {
        id: 1,
        accountType: { id: 1, value: 'CLIENT' },
        prefixType: { id: 1, value: 'OFFICE_NAME' },
      },
    })

    let rejectFirstDelete: (err: unknown) => void = () => {}
    let resolveSecondDelete: () => void = () => {}
    deleteMock
      .mockImplementationOnce(
        () =>
          new Promise<void>((_resolve, reject) => {
            rejectFirstDelete = reject
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise<void>(resolve => {
            resolveSecondDelete = resolve
          })
      )

    let navigateTo: NavigateFunction = () => {}
    renderView('/system/account-number-preferences/1', nav => {
      navigateTo = nav
    })

    await screen.findByText('CLIENT')
    fireEvent.click(screen.getByRole('button', { name: /Delete/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    act(() => {
      navigateTo('/system/account-number-preferences/2')
    })
    await screen.findByText('CLIENT')

    act(() => {
      navigateTo('/system/account-number-preferences/1')
    })
    await screen.findByText('CLIENT')

    fireEvent.click(screen.getByRole('button', { name: /Delete/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    expect(
      (screen.getByRole('button', { name: 'Deleting...' }) as HTMLButtonElement)
        .disabled
    ).toBe(true)

    await act(async () => {
      rejectFirstDelete({
        response: { data: { defaultUserMessage: 'Stale error' } },
      })
    })

    expect(screen.queryByRole('alert')).toBeNull()
    expect(
      (screen.getByRole('button', { name: 'Deleting...' }) as HTMLButtonElement)
        .disabled
    ).toBe(true)

    await act(async () => {
      resolveSecondDelete()
    })

    await waitFor(() => {
      expect(screen.getByTestId('current-path').textContent).toBe(
        '/system/account-number-preferences'
      )
    })
  })
})
