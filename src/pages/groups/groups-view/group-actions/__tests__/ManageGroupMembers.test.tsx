/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import groupsLocale from '@/locales/en-US/groups.json'

const { retrieveOne15Mock, commandMock, searchMock, toastMock } = vi.hoisted(
  () => ({
    retrieveOne15Mock: vi.fn(),
    commandMock: vi.fn(),
    searchMock: vi.fn(),
    toastMock: { error: vi.fn(), info: vi.fn() },
  })
)

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  GroupsApi: class {
    retrieveOne15 = retrieveOne15Mock
    activateOrGenerateCollectionSheet = commandMock
  },
  ClientApi: class {
    retrieveAll21 = searchMock
  },
}))

vi.mock('sonner', () => ({ toast: toastMock }))

import ManageGroupMembers from '../ManageGroupMembers'

const member = { id: 2, displayName: 'Djikam kah' }
const client = { id: 7, displayName: 'Rosa Diaz', officeName: 'Head Office' }

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/groups/42/actions/manage-members']}>
      <Routes>
        <Route
          path="/groups/:id/actions/manage-members"
          element={<ManageGroupMembers />}
        />
      </Routes>
    </MemoryRouter>
  )

const addRosa = async () => {
  renderPage()
  await screen.findByText(member.displayName)
  fireEvent.change(
    screen.getByPlaceholderText(groupsLocale.manageMembers.placeholderSearch),
    { target: { value: 'Rosa' } }
  )
  fireEvent.click(await screen.findByRole('button', { name: /Rosa Diaz/ }))
  fireEvent.click(screen.getByTitle(groupsLocale.manageMembers.titleAdd))
}

describe('ManageGroupMembers', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'groups')) {
      i18next.addResourceBundle('en-US', 'groups', groupsLocale)
    }
    vi.clearAllMocks()
    retrieveOne15Mock.mockResolvedValue({
      data: { name: 'Test Group', officeId: 3, clientMembers: [member] },
    })
    searchMock.mockResolvedValue({ data: { pageItems: [client] } })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
  })

  afterEach(() => {
    cleanup()
  })

  it('searches only the clients of the office of the group', async () => {
    renderPage()
    await screen.findByText(member.displayName)
    fireEvent.change(
      screen.getByPlaceholderText(groupsLocale.manageMembers.placeholderSearch),
      { target: { value: 'Rosa' } }
    )
    await screen.findByRole('button', { name: /Rosa Diaz/ })

    const [officeId, , displayName] = searchMock.mock.calls[0]
    expect(officeId).toBe(3)
    expect(displayName).toBe('Rosa')
  })

  it('does not offer a client that is already a member', async () => {
    searchMock.mockResolvedValue({
      data: { pageItems: [member, { id: 8, displayName: 'Djikam Rosa' }] },
    })
    renderPage()
    await screen.findByText(member.displayName)
    fireEvent.change(
      screen.getByPlaceholderText(groupsLocale.manageMembers.placeholderSearch),
      { target: { value: 'Djikam' } }
    )

    await screen.findByRole('button', { name: 'Djikam Rosa' })
    expect(
      screen.queryByRole('button', { name: member.displayName })
    ).toBeNull()
  })

  it('adds a client with the clientMembers body Fineract takes', async () => {
    commandMock.mockResolvedValue({ data: { groupId: 42, resourceId: 42 } })
    await addRosa()

    await waitFor(() =>
      expect(commandMock).toHaveBeenCalledWith(
        42,
        { clientMembers: [7] },
        'associateClients'
      )
    )
    expect(await screen.findAllByText('Rosa Diaz')).not.toHaveLength(0)
    expect(toastMock.error).not.toHaveBeenCalled()
  })

  it('removes a client with the clientMembers body', async () => {
    commandMock.mockResolvedValue({ data: { groupId: 42, resourceId: 42 } })
    renderPage()
    await screen.findByText(member.displayName)
    fireEvent.click(screen.getByTitle(groupsLocale.manageMembers.titleRemove))

    await waitFor(() =>
      expect(commandMock).toHaveBeenCalledWith(
        42,
        { clientMembers: [2] },
        'disassociateClients'
      )
    )
    await waitFor(() =>
      expect(screen.queryByText(member.displayName)).toBeNull()
    )
  })

  it('shows the Fineract message and keeps the list when the command is refused', async () => {
    commandMock.mockRejectedValue({
      response: {
        status: 400,
        data: {
          defaultUserMessage: 'Validation errors exist.',
          errors: [{ defaultUserMessage: 'Client is already a member.' }],
        },
      },
    })
    renderPage()
    await screen.findByText(member.displayName)
    fireEvent.click(screen.getByTitle(groupsLocale.manageMembers.titleRemove))

    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith(
        'Client is already a member.'
      )
    )
    expect(screen.getByText(member.displayName)).toBeTruthy()
  })

  it('says the change waits for approval and leaves the list as it is', async () => {
    commandMock.mockResolvedValue({
      data: { commandId: 99, rollbackTransaction: true },
    })
    await addRosa()

    await waitFor(() =>
      expect(toastMock.info).toHaveBeenCalledWith(
        groupsLocale.manageMembers.sentForApproval
      )
    )
    expect(
      screen.getByText(groupsLocale.manageMembers.clientMembers).parentElement
        ?.parentElement?.textContent
    ).not.toContain('Rosa Diaz')
  })
})
