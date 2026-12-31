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
} from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  client: vi.fn(),
  command: vi.fn(),
  proposalDate: vi.fn(),
  groups: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ClientApi: class {
    retrieveOne11 = api.client
    activate1 = api.command
    retrieveTransferTemplate = api.proposalDate
  },
  GroupsApi: class {
    retrieveAll24 = api.groups
  },
}))

import i18n from 'i18next'
import AcceptClientTransfer from '../AcceptClientTransfer'
import ReactivateClient from '../ReactivateClient'
import RejectClientTransfer from '../RejectClientTransfer'
import UndoClientRejection from '../UndoClientRejection'
import UndoClientTransfer from '../UndoClientTransfer'

const CurrentPath = () => (
  <output data-testid="path">{useLocation().pathname}</output>
)

const open = (Page: () => React.JSX.Element | null) =>
  render(
    <MemoryRouter initialEntries={['/clients/7/actions/x']}>
      <CurrentPath />
      <Routes>
        <Route path="/clients/:id/actions/x" element={<Page />} />
        <Route path="*" element={null} />
      </Routes>
    </MemoryRouter>
  )

const clientWith = (statusId: number, extra: object = {}) =>
  api.client.mockResolvedValue({
    data: {
      id: 7,
      displayName: 'Asha Rao',
      status: { id: statusId },
      ...extra,
    },
  })

const confirmButton = () =>
  screen.getByRole('button', { name: 'Confirm' }) as HTMLButtonElement

const confirm = async () => {
  await waitFor(() => expect(confirmButton().disabled).toBe(false))
  fireEvent.click(confirmButton())
}

beforeEach(() => {
  Object.values(api).forEach(mock => mock.mockReset())
  api.command.mockResolvedValue({ data: {} })
  api.proposalDate.mockResolvedValue({ data: [2026, 3, 4] })
})
afterEach(cleanup)

describe.each([
  {
    Page: ReactivateClient,
    command: 'reactivate',
    status: 600,
    field: 'reactivationDate',
    label: 'Reactivation Date*',
    timeline: { closedOnDate: [2026, 2, 10] },
    earliest: '2026-02-10',
  },
  {
    Page: UndoClientRejection,
    command: 'undoRejection',
    status: 700,
    field: 'reopenedDate',
    label: 'Reopened On Date*',
    timeline: {},
    earliest: '',
  },
])(
  '$command',
  ({ Page, command, status, field, label, timeline, earliest }) => {
    it('sends the date and returns to the client', async () => {
      clientWith(status, { timeline })
      open(Page)
      fireEvent.change(screen.getByLabelText(label), {
        target: { value: '2026-02-12' },
      })
      await confirm()

      await waitFor(() =>
        expect(screen.getByTestId('path').textContent).toBe(
          '/clients/7/general'
        )
      )
      expect(api.command).toHaveBeenCalledWith(
        7,
        { [field]: '2026-02-12', dateFormat: 'yyyy-MM-dd', locale: 'en' },
        command
      )
    })

    it('limits the date only when Fineract says when the status began', async () => {
      clientWith(status, { timeline })
      open(Page)
      await waitFor(() => expect(confirmButton().disabled).toBe(false))

      expect(screen.getByLabelText(label).getAttribute('min') ?? '').toBe(
        earliest
      )
    })

    it('leaves the page for a client with another status', async () => {
      clientWith(300)
      open(Page)

      await waitFor(() =>
        expect(screen.getByTestId('path').textContent).toBe(
          '/clients/7/general'
        )
      )
      expect(api.command).not.toHaveBeenCalled()
    })

    it('shows why Fineract refused', async () => {
      clientWith(status, { timeline })
      api.command.mockRejectedValue({
        response: {
          data: { errors: [{ defaultUserMessage: 'Not allowed.' }] },
        },
      })
      open(Page)
      await confirm()

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Not allowed.'
      )
    })
  }
)

describe.each([
  { Page: UndoClientTransfer, command: 'withdrawTransfer' },
  { Page: RejectClientTransfer, command: 'rejectTransfer' },
  { Page: AcceptClientTransfer, command: 'acceptTransfer' },
])('$command', ({ Page, command }) => {
  it('shows the proposed date and sends only the note', async () => {
    clientWith(303)
    open(Page)
    const date = screen.getByLabelText('Transfer Date') as HTMLInputElement
    await waitFor(() => expect(date.value).toBe('2026-03-04'))
    expect(date.readOnly).toBe(true)

    fireEvent.change(screen.getByLabelText('Note'), {
      target: { value: ' moved ' },
    })
    await confirm()

    await waitFor(() =>
      expect(api.command).toHaveBeenCalledWith(7, { note: 'moved' }, command)
    )
  })

  it('leaves the page when no transfer is in progress', async () => {
    clientWith(300)
    open(Page)

    await waitFor(() =>
      expect(screen.getByTestId('path').textContent).toBe('/clients/7/general')
    )
  })
})

describe('reactivate with a date before the closing date', () => {
  it('is refused before anything is sent', async () => {
    clientWith(600, { timeline: { closedOnDate: [2026, 2, 10] } })
    open(ReactivateClient)
    fireEvent.change(screen.getByLabelText('Reactivation Date*'), {
      target: { value: '2026-02-09' },
    })
    await waitFor(() => expect(confirmButton().disabled).toBe(false))
    fireEvent.click(confirmButton())

    expect((await screen.findByRole('alert')).textContent).toMatch(
      /closing date/
    )
    expect(api.command).not.toHaveBeenCalled()
  })
})

describe('accepting the transfer of a client that is in a group', () => {
  const inOneGroup = () =>
    clientWith(303, { groups: [{ id: 3 }], transferToOfficeId: 2 })

  it('asks for an active group of the new office', async () => {
    inOneGroup()
    api.groups.mockResolvedValue({
      data: [
        { id: 8, name: 'Lotus', active: true },
        { id: 9, name: 'Old', active: false },
      ],
    })
    open(AcceptClientTransfer)

    const group = await screen.findByLabelText('Destination Group*')
    await waitFor(() => expect(api.groups).toHaveBeenCalledWith(2))
    expect(confirmButton().disabled).toBe(true)

    fireEvent.keyDown(group, { key: 'Enter' })
    const lotus = await screen.findByRole('option', { name: 'Lotus' })
    expect(screen.queryByRole('option', { name: 'Old' })).toBeNull()
    fireEvent.keyDown(lotus, { key: 'Enter' })
    await confirm()

    await waitFor(() =>
      expect(api.command).toHaveBeenCalledWith(
        7,
        { destinationGroupId: 8 },
        'acceptTransfer'
      )
    )
  })

  it('says so when the groups cannot be loaded', async () => {
    inOneGroup()
    api.groups.mockRejectedValue(new Error('down'))
    open(AcceptClientTransfer)

    expect((await screen.findByRole('alert')).textContent).toMatch(/groups/)
    expect(confirmButton().disabled).toBe(true)
  })

  it('cannot be confirmed when the new office has no active group', async () => {
    inOneGroup()
    api.groups.mockResolvedValue({ data: [] })
    open(AcceptClientTransfer)

    expect(await screen.findByText(/no active group/i)).toBeTruthy()
    expect(confirmButton().disabled).toBe(true)
  })
})

describe('moving between pages while an action page is open', () => {
  const Jump = () => {
    const navigate = useNavigate()
    return (
      <>
        <button onClick={() => navigate('/clients/8/actions/x')}>other</button>
        <button onClick={() => navigate('/home')}>leave</button>
      </>
    )
  }
  const openWithJump = (Page: () => React.JSX.Element | null) =>
    render(
      <MemoryRouter initialEntries={['/clients/7/actions/x']}>
        <CurrentPath />
        <Jump />
        <Routes>
          <Route path="/clients/:id/actions/x" element={<Page />} />
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>
    )

  it('does not carry the note over to another client', async () => {
    clientWith(303)
    openWithJump(UndoClientTransfer)
    fireEvent.change(screen.getByLabelText('Note'), {
      target: { value: 'for client 7' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'other' }))

    expect((screen.getByLabelText('Note') as HTMLTextAreaElement).value).toBe(
      ''
    )
  })

  it.each([
    { Page: ReactivateClient, status: 600 },
    { Page: UndoClientTransfer, status: 303 },
  ])(
    'stays where the user went when a command ends ($status)',
    async ({ Page, status }) => {
      clientWith(status)
      let finish: (value: unknown) => void = () => undefined
      api.command.mockReturnValue(new Promise(resolve => (finish = resolve)))
      openWithJump(Page)
      await confirm()
      fireEvent.click(screen.getByRole('button', { name: 'leave' }))

      await act(async () => finish({ data: {} }))

      expect(screen.getByTestId('path').textContent).toBe('/home')
    }
  )

  it('says so when the proposed date cannot be loaded', async () => {
    clientWith(303)
    api.proposalDate.mockRejectedValue(new Error('down'))
    open(UndoClientTransfer)

    expect((await screen.findByRole('alert')).textContent).toMatch(/date/)
  })

  it('does not translate a client name in the breadcrumbs', async () => {
    i18n.addResource('es-ES', 'common', 'nav.home', 'Inicio')
    await i18n.changeLanguage('es-ES')
    clientWith(303, { displayName: 'Home' })
    open(UndoClientTransfer)
    await screen.findByDisplayValue('2026-03-04')
    const crumbs = () =>
      Array.from(document.querySelectorAll('nav li'), item => item.textContent)

    await waitFor(() => expect(crumbs()).toContain('Home'))
    expect(crumbs().filter(name => name === 'Inicio')).toHaveLength(1)
    await i18n.changeLanguage('en-US')
  })
})
