/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { retrieveOne11Mock } = vi.hoisted(() => ({
  retrieveOne11Mock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ClientApi: class {
    retrieveOne11 = retrieveOne11Mock
  },
}))

vi.mock('@/components/datatables/useEntityDatatables', () => ({
  useEntityDatatables: () => [],
}))

vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({ can: () => true }),
}))

import ClientsView from '../ClientsView'

const renderClient = (client: Record<string, unknown>) => {
  retrieveOne11Mock.mockResolvedValue({ data: client })
  return render(
    <MemoryRouter initialEntries={['/clients/12/general']}>
      <Routes>
        <Route path="/clients/:id" element={<ClientsView />}>
          <Route path="general" element={<p>General tab</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  )
}

const openMenu = (container: HTMLElement) => {
  const trigger = container.querySelector('button[aria-haspopup="menu"]')
  if (!trigger) throw new Error('Client menu trigger not found')
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false })
  fireEvent.click(trigger)
}

describe('ClientsView Applications menu visibility', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('hides Applications for a pending client', async () => {
    const { container } = renderClient({
      id: 12,
      displayName: 'Pending Client',
      accountNo: '000000012',
      status: { id: 100, value: 'Pending' },
    })

    expect(
      await screen.findByRole('heading', { name: 'Pending Client' })
    ).toBeTruthy()
    openMenu(container)

    expect(await screen.findByText('Activate')).toBeTruthy()
    expect(screen.queryByText('Applications')).toBeNull()
  })

  it('shows Applications for an active client', async () => {
    const { container } = renderClient({
      id: 12,
      displayName: 'Active Client',
      accountNo: '000000012',
      status: { id: 300, value: 'Active' },
    })

    expect(
      await screen.findByRole('heading', { name: 'Active Client' })
    ).toBeTruthy()
    openMenu(container)

    expect(await screen.findByText('Applications')).toBeTruthy()
    expect(screen.queryByText('Activate')).toBeNull()
  })

  it('hides Applications for a closed client', async () => {
    const { container } = renderClient({
      id: 12,
      displayName: 'Closed Client',
      accountNo: '000000012',
      status: { id: 600, value: 'Closed' },
    })

    expect(
      await screen.findByRole('heading', { name: 'Closed Client' })
    ).toBeTruthy()
    openMenu(container)

    expect(await screen.findByText('Edit')).toBeTruthy()
    expect(screen.queryByText('Applications')).toBeNull()
  })
})
