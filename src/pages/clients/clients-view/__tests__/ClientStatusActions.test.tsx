/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { configureStore } from '@reduxjs/toolkit'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { Provider } from 'react-redux'
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  client: vi.fn(),
  remove: vi.fn(),
  can: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ClientApi: class {
    retrieveOne11 = api.client
    delete8 = api.remove
  },
}))
vi.mock('@/lib/datatables-api', () => ({
  fetchDatatablesFor: async () => [],
  formatDatatableLabel: (name: string) => name,
}))
vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({ can: api.can }),
}))

import ClientsView from '../ClientsView'

const CurrentPath = () => (
  <output data-testid="path">{useLocation().pathname}</output>
)

const Jump = () => {
  const navigate = useNavigate()
  return (
    <>
      <button onClick={() => navigate('/clients/8')}>other</button>
      <button onClick={() => navigate('/home')}>leave</button>
    </>
  )
}

const openMenu = async (statusId: number) => {
  api.client.mockResolvedValue({
    data: { id: 7, displayName: 'Asha Rao', status: { id: statusId } },
  })
  const { container } = render(
    <Provider
      store={configureStore({ reducer: { auth: () => ({ user: null }) } })}
    >
      <MemoryRouter initialEntries={['/clients/7']}>
        <CurrentPath />
        <Jump />
        <Routes>
          <Route path="/clients/:id" element={<ClientsView />} />
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>
    </Provider>
  )
  await screen.findAllByText(/Asha Rao/)
  fireEvent.keyDown(
    container.querySelector('[aria-haspopup="menu"]') as HTMLElement,
    { key: 'Enter' }
  )
}

const actionNames = async () => {
  fireEvent.keyDown(await screen.findByRole('menuitem', { name: 'Actions' }), {
    key: 'ArrowRight',
  })
  await waitFor(() =>
    expect(screen.getAllByRole('menu').length).toBeGreaterThan(1)
  )
  const submenu = screen.getAllByRole('menu').at(-1) as HTMLElement
  return Array.from(
    submenu.querySelectorAll('[role="menuitem"]'),
    item => item.textContent
  )
}

beforeEach(() => {
  api.client.mockReset()
  api.can.mockReset().mockReturnValue(true)
  api.remove.mockReset().mockResolvedValue({ data: {} })
})
afterEach(cleanup)

describe('client actions by status', () => {
  it.each([
    [100, ['Delete', 'Transfer Clients']],
    [600, ['Reactivate', 'Transfer Clients']],
    [700, ['Undo Rejection', 'Transfer Clients']],
    [300, ['Close', 'Transfer Clients']],
    [304, ['Transfer Clients']],
    [
      303,
      [
        'Undo Transfer',
        'Accept Transfer',
        'Reject Transfer',
        'Transfer Clients',
      ],
    ],
  ])('lists the actions of status %i', async (status, names) => {
    await openMenu(status)

    expect(await actionNames()).toEqual(names)
  })

  it.each([300, 304])(
    'lets a client with status %i be transferred',
    async status => {
      await openMenu(status)
      await actionNames()

      fireEvent.click(
        screen.getByRole('menuitem', { name: 'Transfer Clients' })
      )

      expect(screen.getByTestId('path').textContent).toBe(
        '/clients/7/actions/transfer-client'
      )
    }
  )

  it('hides Delete from a role that may not delete clients', async () => {
    api.can.mockImplementation(
      (permission?: string) => permission !== 'DELETE_CLIENT'
    )
    await openMenu(100)

    expect(await actionNames()).toEqual(['Transfer Clients'])
  })

  it('stays on the dialog and shows why a delete was refused', async () => {
    api.remove.mockRejectedValue({
      response: { data: { errors: [{ defaultUserMessage: 'Not allowed.' }] } },
    })
    await openMenu(100)
    await actionNames()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))

    expect((await screen.findByRole('alert')).textContent).toBe('Not allowed.')
    expect(screen.getByTestId('path').textContent).toBe('/clients/7')
  })

  it('deletes a pending client only after confirmation', async () => {
    await openMenu(100)
    await actionNames()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    expect(api.remove).not.toHaveBeenCalled()

    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))

    await waitFor(() =>
      expect(screen.getByTestId('path').textContent).toBe('/clients')
    )
    expect(api.remove).toHaveBeenCalledWith(7)
  })

  const askToDelete = async () => {
    await openMenu(100)
    await actionNames()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    return screen.findByRole('button', { name: 'Delete' })
  }

  it('drops the confirmation when another client is opened', async () => {
    await askToDelete()

    fireEvent.click(screen.getByText('other'))
    await waitFor(() => expect(api.client).toHaveBeenCalledWith(8))

    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(api.remove).not.toHaveBeenCalled()
  })

  it('stays where the user went when a delete ends', async () => {
    let finish: (value: unknown) => void = () => undefined
    api.remove.mockReturnValue(new Promise(resolve => (finish = resolve)))
    fireEvent.click(await askToDelete())
    fireEvent.click(screen.getByText('leave'))

    await act(async () => finish({ data: {} }))

    expect(screen.getByTestId('path').textContent).toBe('/home')
  })
})
