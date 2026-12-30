/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import groupsLocale from '@/locales/en-US/groups.json'

const { retrieveAll24Mock } = vi.hoisted(() => ({
  retrieveAll24Mock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  GroupsApi: class {
    retrieveAll24 = retrieveAll24Mock
  },
}))

import Groups from '../Groups'

// Pick the args we check from a retrieveAll24 call
const callArgs = (index: number) => {
  const args = retrieveAll24Mock.mock.calls[index]
  return {
    externalId: args[2],
    name: args[3],
    offset: args[6],
    limit: args[7],
    orderBy: args[8],
    sortOrder: args[9],
  }
}

const lastCallArgs = () => callArgs(retrieveAll24Mock.mock.calls.length - 1)

const renderGroups = () =>
  render(
    <MemoryRouter>
      <Groups />
    </MemoryRouter>
  )

describe('Groups list', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'groups')) {
      i18next.addResourceBundle('en-US', 'groups', groupsLocale)
    }
    vi.clearAllMocks()
    retrieveAll24Mock.mockResolvedValue({
      data: {
        totalFilteredRecords: 13,
        pageItems: [
          { id: 1, name: 'Active Group', status: { id: 300 } },
          { id: 2, name: 'Pending Group', status: { id: 100 } },
          { id: 3, name: 'Closed Group', status: { id: 600 } },
        ],
      },
    })
  })

  afterEach(() => {
    cleanup()
  })

  it('asks the server for one page and uses the server total', async () => {
    renderGroups()

    await screen.findByText('Active Group')
    expect(callArgs(0)).toMatchObject({ offset: 0, limit: 10 })
    expect(screen.getByText(/of 13 items/)).toBeTruthy()
  })

  it('asks the server for the next page when Next is clicked', async () => {
    renderGroups()
    await screen.findByText('Active Group')

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    await vi.waitFor(() => {
      expect(lastCallArgs()).toMatchObject({ offset: 10, limit: 10 })
    })
  })

  it('sends the name and external id search to the server', async () => {
    renderGroups()
    await screen.findByText('Active Group')

    fireEvent.change(screen.getByPlaceholderText('Search by Name...'), {
      target: { value: 'check' },
    })
    await vi.waitFor(() => {
      expect(lastCallArgs()).toMatchObject({ name: 'check', offset: 0 })
    })

    fireEvent.change(screen.getByPlaceholderText('Search by External ID...'), {
      target: { value: 'EXT-1' },
    })
    await vi.waitFor(() => {
      expect(lastCallArgs()).toMatchObject({
        name: 'check',
        externalId: 'EXT-1',
      })
    })
  })

  it('waits for typing to stop before searching', async () => {
    renderGroups()
    await screen.findByText('Active Group')
    const nameInput = screen.getByPlaceholderText('Search by Name...')

    for (const value of ['K', 'Ku', 'Kum', 'Kuma', 'Kumar']) {
      fireEvent.change(nameInput, { target: { value } })
    }
    await vi.waitFor(() => {
      expect(lastCallArgs()).toMatchObject({ name: 'Kumar' })
    })

    const searchCalls = retrieveAll24Mock.mock.calls.filter(args => args[3])
    expect(searchCalls).toHaveLength(1)
  })

  it('disables paging until the new search has loaded', async () => {
    renderGroups()
    await screen.findByText('Active Group')
    const nextButton = screen.getByRole('button', { name: 'Next' })
    expect(nextButton).toHaveProperty('disabled', false)

    fireEvent.change(screen.getByPlaceholderText('Search by Name...'), {
      target: { value: 'check' },
    })
    expect(nextButton).toHaveProperty('disabled', true)

    await vi.waitFor(() => {
      expect(lastCallArgs()).toMatchObject({ name: 'check' })
      expect(nextButton).toHaveProperty('disabled', false)
    })
  })

  it('shows pending groups and hides closed ones until the box is ticked', async () => {
    renderGroups()
    await screen.findByText('Active Group')

    expect(screen.getByText('Pending Group')).toBeTruthy()
    expect(screen.queryByText('Closed Group')).toBeNull()

    fireEvent.click(screen.getByLabelText('Show Closed Groups'))

    expect(screen.getByText('Closed Group')).toBeTruthy()
  })

  it('says the page holds only closed groups instead of No results', async () => {
    retrieveAll24Mock.mockResolvedValue({
      data: {
        totalFilteredRecords: 2,
        pageItems: [
          { id: 1, name: 'Closed One', status: { id: 600 } },
          { id: 2, name: 'Closed Two', status: { id: 600 } },
        ],
      },
    })
    renderGroups()

    expect(await screen.findByText(groupsLocale.allClosedOnPage)).toBeTruthy()
    expect(screen.queryByText('No results found.')).toBeNull()
  })

  it('shows No results when the server sends back no groups', async () => {
    retrieveAll24Mock.mockResolvedValue({
      data: { totalFilteredRecords: 0, pageItems: [] },
    })
    renderGroups()

    expect(await screen.findByText('No results found.')).toBeTruthy()
  })

  it('shows No results on an empty page even when the total is not zero', async () => {
    retrieveAll24Mock.mockResolvedValue({
      data: { totalFilteredRecords: 9, pageItems: [] },
    })
    renderGroups()

    expect(await screen.findByText('No results found.')).toBeTruthy()
    expect(screen.queryByText(groupsLocale.allClosedOnPage)).toBeNull()
  })

  it('sorts by name on the server: asc, then desc, then back to id', async () => {
    renderGroups()
    await screen.findByText('Active Group')
    const nameHeader = screen.getByRole('button', { name: 'Name' })

    fireEvent.click(nameHeader)
    await vi.waitFor(() => {
      expect(lastCallArgs()).toMatchObject({
        orderBy: 'name',
        sortOrder: 'asc',
      })
    })

    fireEvent.click(nameHeader)
    await vi.waitFor(() => {
      expect(lastCallArgs()).toMatchObject({
        orderBy: 'name',
        sortOrder: 'desc',
      })
    })

    fireEvent.click(nameHeader)
    await vi.waitFor(() => {
      expect(lastCallArgs()).toMatchObject({ orderBy: 'id', sortOrder: 'asc' })
    })
  })

  it('asks the server for groups in id order when no sorting is chosen', async () => {
    renderGroups()
    await screen.findByText('Active Group')

    expect(lastCallArgs()).toMatchObject({ orderBy: 'id', sortOrder: 'asc' })
  })

  it('goes back to page 1 when sorting by office name', async () => {
    renderGroups()
    await screen.findByText('Active Group')

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await vi.waitFor(() => {
      expect(lastCallArgs()).toMatchObject({ offset: 10 })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Office Name' }))
    await vi.waitFor(() => {
      expect(lastCallArgs()).toMatchObject({
        orderBy: 'officeName',
        sortOrder: 'asc',
        offset: 0,
      })
    })
  })

  it('opens the bulk import page for groups from Import Group', async () => {
    render(
      <MemoryRouter initialEntries={['/groups']}>
        <Routes>
          <Route path="/groups" element={<Groups />} />
          <Route
            path="/organization/bulk-import/groups"
            element={<div>Bulk import groups page</div>}
          />
        </Routes>
      </MemoryRouter>
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Import Group' }))

    expect(await screen.findByText('Bulk import groups page')).toBeTruthy()
  })
})
