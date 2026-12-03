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
import i18next from 'i18next'
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
  type NavigateFunction,
} from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import centersLocale from '@/locales/en-US/centers.json'

const { retrieveOne14Mock, update12Mock } = vi.hoisted(() => ({
  retrieveOne14Mock: vi.fn(),
  update12Mock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  CentersApi: class {
    retrieveOne14 = retrieveOne14Mock
    update12 = update12Mock
  },
}))

import EditCenters from '../EditCenters'

function RouteHarness({
  onNavigateReady,
}: {
  onNavigateReady?: (nav: NavigateFunction) => void
}) {
  const navigate = useNavigate()
  const location = useLocation()
  onNavigateReady?.(navigate)

  return (
    <>
      <div data-testid="current-path">{location.pathname}</div>
      <Routes>
        <Route path="/centers" element={<div>Centers list page</div>} />
        <Route path="/centers/:id/edit" element={<EditCenters />} />
        <Route
          path="/centers/:id/general"
          element={<div>Center detail page</div>}
        />
      </Routes>
    </>
  )
}

const mockRetrieveCenters = () => {
  retrieveOne14Mock.mockImplementation(async (centerId: number) => ({
    data: {
      id: centerId,
      name: `Center ${centerId}`,
      externalId: `EXT-${centerId}`,
      staffId: 10,
      staffOptions: [{ id: 10, displayName: 'Alice' }],
    },
  }))
}

describe('EditCenters submission lifecycle', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'centers')) {
      i18next.addResourceBundle('en-US', 'centers', centersLocale)
    }
    vi.clearAllMocks()
    mockRetrieveCenters()
  })

  afterEach(() => {
    cleanup()
  })

  it('navigates to center detail page after successful save when user stays on form', async () => {
    let resolveUpdate: () => void = () => {}
    update12Mock.mockImplementation(
      () =>
        new Promise<void>(resolve => {
          resolveUpdate = resolve
        })
    )

    render(
      <MemoryRouter initialEntries={['/centers/1/edit']}>
        <RouteHarness />
      </MemoryRouter>
    )

    await screen.findByDisplayValue('Center 1')

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(update12Mock).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveUpdate()
    })

    await waitFor(() => {
      expect(screen.getByTestId('current-path').textContent).toBe(
        '/centers/1/general'
      )
    })
  })

  it('ignores save completion after leaving via Centers breadcrumb before PUT resolves', async () => {
    let resolveUpdate: () => void = () => {}
    update12Mock.mockImplementation(
      () =>
        new Promise<void>(resolve => {
          resolveUpdate = resolve
        })
    )

    render(
      <MemoryRouter initialEntries={['/centers/1/edit']}>
        <RouteHarness />
      </MemoryRouter>
    )

    await screen.findByDisplayValue('Center 1')

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeTruthy()

    // Select the Centers breadcrumb while PUT is still pending
    fireEvent.click(screen.getByText('Centers'))
    await screen.findByText('Centers list page')
    expect(screen.getByTestId('current-path').textContent).toBe('/centers')

    await act(async () => {
      resolveUpdate()
    })

    expect(screen.getByTestId('current-path').textContent).toBe('/centers')
  })

  it('ignores stale save completion and rejection when route ID changes before PUT settles', async () => {
    let resolveFirst: () => void = () => {}
    let rejectSecond: (err: Error) => void = () => {}

    update12Mock
      .mockImplementationOnce(
        () =>
          new Promise<void>(resolve => {
            resolveFirst = resolve
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise<void>((_, reject) => {
            rejectSecond = reject
          })
      )

    let navigateTo: NavigateFunction = () => {}
    render(
      <MemoryRouter initialEntries={['/centers/1/edit']}>
        <RouteHarness
          onNavigateReady={nav => {
            navigateTo = nav
          }}
        />
      </MemoryRouter>
    )

    await screen.findByDisplayValue('Center 1')

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeTruthy()

    // Navigate directly to another center's edit form while center 1's save is pending
    act(() => {
      navigateTo('/centers/2/edit')
    })

    await screen.findByDisplayValue('Center 2')
    expect(screen.getByRole('button', { name: 'Submit' })).toBeTruthy()

    // Old center 1 save resolves; must not redirect to /centers/1/general
    await act(async () => {
      resolveFirst()
    })
    expect(screen.getByTestId('current-path').textContent).toBe(
      '/centers/2/edit'
    )

    // Submit center 2, then navigate away before center 2 rejects
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    act(() => {
      navigateTo('/centers/3/edit')
    })
    await screen.findByDisplayValue('Center 3')

    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {})
    await act(async () => {
      rejectSecond(new Error('Network error'))
    })
    consoleErrorSpy.mockRestore()

    expect(screen.getByTestId('current-path').textContent).toBe(
      '/centers/3/edit'
    )
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('displays error and re-enables form if PUT rejects while user stays on form', async () => {
    let rejectUpdate: (err: Error) => void = () => {}
    update12Mock.mockImplementation(
      () =>
        new Promise<void>((_, reject) => {
          rejectUpdate = reject
        })
    )

    render(
      <MemoryRouter initialEntries={['/centers/1/edit']}>
        <RouteHarness />
      </MemoryRouter>
    )

    await screen.findByDisplayValue('Center 1')

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {})
    await act(async () => {
      rejectUpdate(new Error('Server error'))
    })
    consoleErrorSpy.mockRestore()

    await screen.findByRole('alert')
    expect(screen.getByText('Failed to update center.')).toBeTruthy()
    expect(
      (screen.getByRole('button', { name: 'Submit' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  })
})
