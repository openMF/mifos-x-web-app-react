/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { http, retrieve } = vi.hoisted(() => ({
  http: { get: vi.fn(), post: vi.fn() },
  retrieve: vi.fn(),
}))
vi.mock('@/lib/axios', () => ({ default: http }))
vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  SavingsAccountApi: class {
    retrieveOne25 = retrieve
  },
}))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
vi.mock('@/components/custom/navbar/Dropdown', () => ({ default: () => null }))
vi.mock('@/lib/business-date', async () => {
  const { useState } = await import('react')
  return { useBusinessDateState: () => useState('2026-12-20') }
})

import { setTenantId } from '@/lib/http-client'

import SavingsAccountView from '../../SavingProductView'
import SavingProductChargesTab from '../SavingProductChargesTab'

const account = (id: number) => ({
  id,
  clientId: 7,
  accountNo: `ACC-${id}`,
  status: { value: 'Active', active: true },
  charges: [{ id: 9, name: 'Fee', amountOutstanding: 10 }],
})

const open = async () => {
  const router = createMemoryRouter(
    [
      {
        path: '/clients/:clientId/savings-accounts/:accountId',
        element: <SavingsAccountView />,
        children: [
          { path: 'general', element: <p>general tab</p> },
          { path: 'charges', element: <SavingProductChargesTab /> },
        ],
      },
    ],
    { initialEntries: ['/clients/7/savings-accounts/1/charges'] }
  )
  render(<RouterProvider router={router} />)
  await screen.findByText('Account No: ACC-1')
  return router
}

const waiveButton = () =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: 'charges.titles.waive',
  })
const waive = async () => {
  fireEvent.click(waiveButton())
  fireEvent.click(
    await screen.findByRole('button', { name: 'buttons.confirm' })
  )
}

describe('SavingProductChargesTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    setTenantId('default')
    retrieve.mockImplementation((id: number) =>
      Promise.resolve({ data: account(id) })
    )
    http.post.mockResolvedValue({ data: {} })
  })
  afterEach(cleanup)

  it('keeps the account shown when an action on the previous one finishes', async () => {
    let finish = (_: unknown) => {}
    http.post.mockReturnValue(new Promise(resolve => (finish = resolve)))
    const router = await open()
    await waive()
    expect(http.post).toHaveBeenCalledTimes(1)

    await act(() => router.navigate('/clients/7/savings-accounts/2/charges'))
    await screen.findByText('Account No: ACC-2')
    await act(async () => finish({ data: {} }))

    expect(screen.getByText('Account No: ACC-2')).toBeTruthy()
    expect(retrieve.mock.calls.map(c => c[0])).toEqual([1, 2])
  })

  it('offers no other action until the account is loaded again', async () => {
    await open()
    let reloaded = (_: unknown) => {}
    retrieve.mockReturnValue(new Promise(resolve => (reloaded = resolve)))
    await waive()

    await waitFor(() => expect(retrieve).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(waiveButton().disabled).toBe(true))

    await act(async () => reloaded({ data: account(1) }))
    expect(waiveButton().disabled).toBe(false)
  })

  it('still offers no action after a failed reload and a tab change', async () => {
    const router = await open()
    retrieve.mockRejectedValueOnce(new Error('offline'))
    await waive()
    await waitFor(() => expect(retrieve).toHaveBeenCalledTimes(2))

    await act(() => router.navigate('/clients/7/savings-accounts/1/general'))
    await screen.findByText('general tab')
    await act(() => router.navigate('/clients/7/savings-accounts/1/charges'))
    expect(waiveButton().disabled).toBe(true)
  })

  it('does not send an action again while it is on its way in another tab', async () => {
    let finish = (_: unknown) => {}
    http.post.mockReturnValue(new Promise(resolve => (finish = resolve)))
    const router = await open()
    await waive()
    await act(() => router.navigate('/clients/7/savings-accounts/1/general'))
    await act(() => router.navigate('/clients/7/savings-accounts/1/charges'))
    expect(waiveButton().disabled).toBe(true)

    await act(async () => finish({ data: {} }))
    await waitFor(() => expect(waiveButton().disabled).toBe(false))
    expect(http.post).toHaveBeenCalledTimes(1)
    expect(retrieve).toHaveBeenCalledTimes(2)
  })

  it('keeps an account out of date when an action on another one finishes', async () => {
    let finish = (_: unknown) => {}
    http.post.mockReturnValueOnce(new Promise(resolve => (finish = resolve)))
    const router = await open()
    await waive()
    await act(() => router.navigate('/clients/7/savings-accounts/2/charges'))
    await screen.findByText('Account No: ACC-2')
    retrieve.mockRejectedValueOnce(new Error('offline'))
    await waive()
    await waitFor(() => expect(retrieve).toHaveBeenCalledTimes(3))

    await act(async () => finish({ data: {} }))
    expect(waiveButton().disabled).toBe(true)
  })

  it('sends nothing after another tab signed in to another tenant', async () => {
    await open()
    fireEvent.click(waiveButton())
    const confirm = await screen.findByRole('button', {
      name: 'buttons.confirm',
    })
    setTenantId('other')
    fireEvent.click(confirm)

    await screen.findByText('view.targetChanged')
    expect(http.post).not.toHaveBeenCalled()
  })
})
