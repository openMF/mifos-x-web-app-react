/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { configureStore } from '@reduxjs/toolkit'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { retrieveClient } = vi.hoisted(() => ({ retrieveClient: vi.fn() }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ClientApi: class {
    retrieveOne11 = retrieveClient
  },
}))
vi.mock('@/lib/datatables-api', () => ({
  fetchDatatablesFor: async () => [],
  formatDatatableLabel: (name: string) => name,
}))

import ClientsView from '../ClientsView'

const CurrentPath = () => (
  <output data-testid="path">{useLocation().pathname}</output>
)

const renderClient = () =>
  render(
    <Provider
      store={configureStore({ reducer: { auth: () => ({ user: null }) } })}
    >
      <MemoryRouter initialEntries={['/clients/7']}>
        <CurrentPath />
        <Routes>
          <Route path="/clients/:id" element={<ClientsView />}>
            <Route path="*" element={null} />
          </Route>
          <Route path="/clients/:id/edit" element={null} />
        </Routes>
      </MemoryRouter>
    </Provider>
  )

const currentPath = () => screen.getByTestId('path').textContent

describe('ClientsView links while the client is loading', () => {
  beforeEach(() => {
    // The client never arrives, as on a very slow connection.
    retrieveClient.mockReset().mockReturnValue(new Promise(() => undefined))
  })

  afterEach(() => {
    cleanup()
  })

  it.each([
    ['General', 'general'],
    ['Personal Data', 'personal-data'],
    ['Address', 'address'],
    ['Family Members', 'family-members'],
    ['Identities', 'identities'],
    ['Documents', 'documents'],
    ['Notes', 'notes'],
  ])('opens the %s tab of the client in the address', (label, tab) => {
    renderClient()

    fireEvent.click(screen.getByRole('button', { name: label }))

    expect(currentPath()).toBe(`/clients/7/${tab}`)
  })

  it('opens the edit page of the client in the address', async () => {
    const { container } = renderClient()

    fireEvent.keyDown(
      container.querySelector('[aria-haspopup="menu"]') as HTMLElement,
      { key: 'Enter' }
    )
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }))

    expect(currentPath()).toBe('/clients/7/edit')
  })
})
