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
import { AxiosError } from 'axios'
import i18next from 'i18next'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import centersLocale from '@/locales/en-US/centers.json'

const { retrieveCenterMock, listGroupsMock, postMock, granted } = vi.hoisted(
  () => ({
    retrieveCenterMock: vi.fn(),
    listGroupsMock: vi.fn(),
    postMock: vi.fn(),
    granted: { current: [] as string[] },
  })
)

vi.mock('@/fineract-api', () => ({
  CentersApi: class {
    retrieveOne14 = retrieveCenterMock
  },
  GroupsApi: class {
    retrieveAll24 = listGroupsMock
  },
}))
vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))
vi.mock('@/lib/axios', () => ({ default: { post: postMock } }))
vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({
    can: (permission: string) => granted.current.includes(permission),
  }),
}))

import ManageCenterGroups from '../ManageCenterGroups'

const member = { id: 2, name: 'Group Two', officeName: 'Head Office' }
const orphan = { id: 7, name: 'Group Seven', officeName: 'Head Office' }

const center = (groupMembers: object[]) => ({
  data: { id: 35, name: 'Center 35', officeId: 1, groupMembers },
})

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/centers/35/actions/manage-groups']}>
      <Link to="/centers/36/actions/manage-groups">other center</Link>
      <Routes>
        <Route
          path="/centers/:id/actions/manage-groups"
          element={<ManageCenterGroups />}
        />
      </Routes>
    </MemoryRouter>
  )

const chooseGroup = async () => {
  fireEvent.change(await screen.findByLabelText('Group'), {
    target: { value: 'Gro' },
  })
  fireEvent.click(
    await screen.findByRole(
      'button',
      { name: /Group Seven/ },
      { timeout: 2000 }
    )
  )
}

describe('ManageCenterGroups', () => {
  beforeEach(() => {
    i18next.addResourceBundle('en-US', 'centers', centersLocale)
    vi.clearAllMocks()
    granted.current = ['DISASSOCIATEGROUPS_CENTER']
    retrieveCenterMock.mockResolvedValue(center([member]))
    listGroupsMock.mockResolvedValue({ data: [orphan] })
    postMock.mockResolvedValue({ data: { resourceId: 35 } })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('lists the groups that belong to the center', async () => {
    renderPage()

    expect(await screen.findByText('Group Two')).toBeTruthy()
    expect(retrieveCenterMock).toHaveBeenCalledWith(35, undefined, {
      params: { associations: 'groupMembers' },
    })
  })

  it('searches only unassigned groups of the center office', async () => {
    renderPage()
    await chooseGroup()

    expect(listGroupsMock).toHaveBeenCalledWith(
      1,
      undefined,
      undefined,
      'Gro',
      undefined,
      undefined,
      undefined,
      undefined,
      'name',
      'ASC',
      true
    )
  })

  it('associates the chosen group and reloads the members', async () => {
    renderPage()
    await chooseGroup()
    retrieveCenterMock.mockResolvedValue(center([member, orphan]))

    fireEvent.click(screen.getByRole('button', { name: 'Add group to center' }))

    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith(
        '/v1/centers/35?command=associateGroups',
        { groupMembers: [7] }
      )
    )
    expect(await screen.findByText('Group Seven')).toBeTruthy()
  })

  it('locks the search while a change is being saved', async () => {
    postMock.mockReturnValue(new Promise(() => {}))
    renderPage()
    await chooseGroup()

    fireEvent.click(screen.getByRole('button', { name: 'Add group to center' }))

    // Otherwise the reply would erase whatever was chosen in the meantime.
    expect(screen.getByLabelText<HTMLInputElement>('Group').disabled).toBe(true)
  })

  it('disassociates a group after the user confirms', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderPage()
    await screen.findByText('Group Two')
    retrieveCenterMock.mockResolvedValue(center([]))

    fireEvent.click(
      screen.getByRole('button', { name: 'Remove Group Two from center' })
    )

    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith(
        '/v1/centers/35?command=disassociateGroups',
        { groupMembers: [2] }
      )
    )
    expect(
      await screen.findByText('No groups in this center yet.')
    ).toBeTruthy()
  })

  it('searches again after the members change', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderPage()
    await chooseGroup()

    fireEvent.click(
      screen.getByRole('button', { name: 'Remove Group Two from center' })
    )

    await waitFor(() => expect(listGroupsMock).toHaveBeenCalledTimes(2))
  })

  it('drops the chosen group when the page moves to another center', async () => {
    renderPage()
    await chooseGroup()

    fireEvent.click(screen.getByRole('link', { name: 'other center' }))

    const add = await screen.findByRole<HTMLButtonElement>('button', {
      name: 'Add group to center',
    })
    await waitFor(() =>
      expect(retrieveCenterMock).toHaveBeenLastCalledWith(36, undefined, {
        params: { associations: 'groupMembers' },
      })
    )
    expect(add.isConnected && add.disabled).toBe(true)
    expect(screen.getByLabelText<HTMLInputElement>('Group').value).toBe('')
  })

  it('keeps the group when the user does not confirm', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderPage()
    await screen.findByText('Group Two')

    fireEvent.click(
      screen.getByRole('button', { name: 'Remove Group Two from center' })
    )

    expect(postMock).not.toHaveBeenCalled()
  })

  it('shows why Fineract refused and keeps the list as it is', async () => {
    postMock.mockRejectedValue(
      new AxiosError(
        'Request failed',
        'ERR_BAD_REQUEST',
        undefined,
        undefined,
        {
          status: 403,
          data: { errors: [{ defaultUserMessage: 'Group has a loan.' }] },
        } as never
      )
    )
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderPage()
    await screen.findByText('Group Two')

    fireEvent.click(
      screen.getByRole('button', { name: 'Remove Group Two from center' })
    )

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Group has a loan.'
    )
    expect(screen.getByText('Group Two')).toBeTruthy()
  })

  it('hides removal from a user who may not disassociate', async () => {
    granted.current = []
    renderPage()
    await screen.findByText('Group Two')

    expect(
      screen.queryByRole('button', { name: 'Remove Group Two from center' })
    ).toBeNull()
  })

  it('says so when the center cannot be loaded', async () => {
    retrieveCenterMock.mockRejectedValue(new Error('down'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderPage()

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Failed to load center details.'
    )
  })
})
