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
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import groupsLocale from '@/locales/en-US/groups.json'

const { retrieveGroupMock, searchGroupsMock, transferMock } = vi.hoisted(
  () => ({
    retrieveGroupMock: vi.fn(),
    searchGroupsMock: vi.fn(),
    transferMock: vi.fn(),
  })
)

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  GroupsApi: class {
    retrieveOne15 = retrieveGroupMock
    retrieveAll24 = searchGroupsMock
    activateOrGenerateCollectionSheet = transferMock
  },
}))

import TransferClients from '../TransferClients'

const texts = groupsLocale.transferClients

function GroupPage() {
  const { state } = useLocation()
  return <div>Group page: {state?.successMessage}</div>
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/groups/42/actions/transfer-clients']}>
      <Routes>
        <Route
          path="/groups/:id/actions/transfer-clients"
          element={<TransferClients />}
        />
        <Route path="/groups/:id/general" element={<GroupPage />} />
      </Routes>
    </MemoryRouter>
  )
}

const submitButton = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: 'Submit' })

const groupInput = () =>
  screen.getByLabelText<HTMLInputElement>(texts.labelDestinationGroup)

async function selectMembers(...names: string[]) {
  await waitFor(() => expect(groupInput().disabled).toBe(false))
  fireEvent.click(screen.getByLabelText(texts.labelSelectMembers))
  for (const name of names) {
    fireEvent.click(await screen.findByLabelText(name))
  }
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
}

async function selectGroup(name: string) {
  await waitFor(() => expect(groupInput().disabled).toBe(false))
  fireEvent.change(groupInput(), { target: { value: 'Target' } })
  fireEvent.click(await screen.findByText(name))
}

describe('TransferClients', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'groups')) {
      i18next.addResourceBundle('en-US', 'groups', groupsLocale)
    }
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    retrieveGroupMock.mockResolvedValue({
      data: {
        id: 42,
        name: 'Source Group',
        officeId: 3,
        clientMembers: [
          { id: 7, displayName: 'Asha Rao' },
          { id: 8, displayName: 'Dev Shah' },
          { id: 9, displayName: 'Esha Jain' },
        ],
      },
    })
    searchGroupsMock.mockResolvedValue({
      data: {
        pageItems: [
          { id: 42, name: 'Source Group' },
          { id: 50, name: 'Target Group', staffName: 'Officer, Loan' },
        ],
      },
    })
    transferMock.mockResolvedValue({ data: { resourceId: 42 } })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('sends the selected members to the chosen group', async () => {
    renderPage()
    expect(submitButton().disabled).toBe(true)

    await selectMembers('Asha Rao', 'Esha Jain')
    expect(submitButton().disabled).toBe(true)

    await selectGroup('Target Group')
    expect(submitButton().disabled).toBe(false)
    fireEvent.click(submitButton())

    expect(await screen.findByText(`Group page: ${texts.success}`)).toBeTruthy()
    expect(transferMock).toHaveBeenCalledTimes(1)
    expect(transferMock).toHaveBeenCalledWith(
      42,
      {
        clients: [{ id: 7 }, { id: 9 }],
        destinationGroupId: 50,
        inheritDestinationGroupLoanOfficer: false,
        locale: 'en',
      },
      'transferClients'
    )
  })

  it('sends the inherit loan officer choice', async () => {
    renderPage()
    await selectMembers('Asha Rao')
    fireEvent.click(screen.getByLabelText(texts.labelInheritLoanOfficer))
    await selectGroup('Target Group')
    fireEvent.click(submitButton())

    await waitFor(() => expect(transferMock).toHaveBeenCalled())
    expect(transferMock.mock.calls[0][1]).toMatchObject({
      inheritDestinationGroupLoanOfficer: true,
    })
  })

  it('says when the transfer is sent for approval', async () => {
    transferMock.mockResolvedValue({
      data: { commandId: 12, rollbackTransaction: true },
    })
    renderPage()
    await selectMembers('Asha Rao')
    await selectGroup('Target Group')
    fireEvent.click(submitButton())

    expect(
      await screen.findByText(`Group page: ${texts.sentForApproval}`)
    ).toBeTruthy()
  })

  it('searches groups of the same office and leaves out the current group', async () => {
    renderPage()
    await waitFor(() => expect(groupInput().disabled).toBe(false))
    fireEvent.change(groupInput(), { target: { value: 'Target' } })

    expect(
      await screen.findByRole('button', { name: 'Target Group' })
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Source Group' })).toBeNull()
    expect(searchGroupsMock.mock.calls[0][0]).toBe(3)
    expect(searchGroupsMock.mock.calls[0][3]).toBe('Target')
  })

  it('shows the details of the chosen group and clears them when the name is edited', async () => {
    renderPage()
    await selectMembers('Asha Rao')
    await selectGroup('Target Group')

    expect(screen.getByText('Officer, Loan')).toBeTruthy()
    expect(screen.getByText(texts.details.notActivated)).toBeTruthy()

    fireEvent.change(groupInput(), { target: { value: 'Target Gro' } })
    expect(screen.queryByText('Officer, Loan')).toBeNull()
    expect(submitButton().disabled).toBe(true)
  })

  it('shows the Fineract error and stays on the page', async () => {
    transferMock.mockRejectedValue({
      response: {
        data: { errors: [{ defaultUserMessage: 'Transfer not allowed' }] },
      },
    })
    renderPage()
    await selectMembers('Asha Rao')
    await selectGroup('Target Group')
    fireEvent.click(submitButton())

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Transfer not allowed'
    )
    expect(submitButton().disabled).toBe(false)

    // the old error goes away when the form is changed
    fireEvent.click(screen.getByLabelText(texts.labelInheritLoanOfficer))
    expect(screen.queryByRole('alert')).toBeNull()

    fireEvent.click(submitButton())
    await screen.findByRole('alert')
    await selectMembers('Dev Shah')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('asks to check the members when there is no reply from Fineract', async () => {
    transferMock.mockRejectedValue(new Error('Network Error'))
    renderPage()
    await selectMembers('Asha Rao')
    await selectGroup('Target Group')
    fireEvent.click(submitButton())

    expect((await screen.findByRole('alert')).textContent).toBe(
      texts.errors.notConfirmed
    )
  })

  it('hides the old results when the search text changes', async () => {
    renderPage()
    await waitFor(() => expect(groupInput().disabled).toBe(false))
    fireEvent.change(groupInput(), { target: { value: 'Target' } })
    await screen.findByText('Target Group')

    fireEvent.change(groupInput(), { target: { value: 'Other' } })
    expect(screen.queryByText('Target Group')).toBeNull()
  })

  it('shows 10 groups even when the current group is in the results', async () => {
    const pageItems = Array.from({ length: 11 }, (_, i) => ({
      id: 42 + i,
      name: `Group ${i}`,
    }))
    searchGroupsMock.mockResolvedValue({ data: { pageItems } })
    renderPage()
    await waitFor(() => expect(groupInput().disabled).toBe(false))
    fireEvent.change(groupInput(), { target: { value: 'Group' } })

    expect(
      await screen.findAllByRole('button', { name: /^Group / })
    ).toHaveLength(10)
    expect(searchGroupsMock.mock.calls[0][7]).toBe(11)
  })

  it('shows a message when the group has no members', async () => {
    retrieveGroupMock.mockResolvedValue({
      data: { id: 42, name: 'Empty Group', officeId: 3 },
    })
    renderPage()
    expect(await screen.findByText(texts.noMembers)).toBeTruthy()
  })

  it('shows an error when the group or the search fails to load', async () => {
    retrieveGroupMock.mockRejectedValueOnce(new Error('failed'))
    renderPage()
    expect((await screen.findByRole('alert')).textContent).toBe(
      texts.errors.failedLoad
    )
    expect(groupInput().disabled).toBe(true)
    cleanup()

    searchGroupsMock.mockRejectedValue(new Error('failed'))
    renderPage()
    await waitFor(() => expect(groupInput().disabled).toBe(false))
    fireEvent.change(groupInput(), { target: { value: 'Target' } })
    expect((await screen.findByRole('alert')).textContent).toBe(
      texts.errors.failedSearch
    )
  })
})
