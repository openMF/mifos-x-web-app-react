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

import centersLocale from '@/locales/en-US/centers.json'

const { retrieveAll23Mock } = vi.hoisted(() => ({
  retrieveAll23Mock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  CentersApi: class {
    retrieveAll23 = retrieveAll23Mock
  },
}))

import Centers from '../Centers'

// Pick the args we check from a retrieveAll23 call
const callArgs = (index: number) => {
  const args = retrieveAll23Mock.mock.calls[index]
  return {
    externalId: args[2],
    name: args[3],
    offset: args[6],
    limit: args[7],
    orderBy: args[8],
    sortOrder: args[9],
  }
}

const lastCallArgs = () => callArgs(retrieveAll23Mock.mock.calls.length - 1)

const renderCenters = () =>
  render(
    <MemoryRouter>
      <Centers />
    </MemoryRouter>
  )

describe('Centers list', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'centers')) {
      i18next.addResourceBundle('en-US', 'centers', centersLocale)
    }
    vi.clearAllMocks()
    retrieveAll23Mock.mockResolvedValue({
      data: {
        totalFilteredRecords: 14,
        pageItems: [
          { id: 1, name: 'Active Center', status: { id: 300 } },
          { id: 2, name: 'Pending Center', status: { id: 100 } },
          { id: 3, name: 'Closed Center', status: { id: 600 } },
        ],
      },
    })
  })

  afterEach(() => {
    cleanup()
  })

  it('asks the server for one page and uses the server total', async () => {
    renderCenters()

    await screen.findByText('Active Center')
    expect(callArgs(0)).toMatchObject({ offset: 0, limit: 10 })
    expect(screen.getByText(/of 14 items/)).toBeTruthy()
  })

  it('asks the server for the next page when Next is clicked', async () => {
    renderCenters()
    await screen.findByText('Active Center')

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    await vi.waitFor(() => {
      expect(lastCallArgs()).toMatchObject({ offset: 10, limit: 10 })
    })
  })

  it('sends the name and external id search to the server', async () => {
    renderCenters()
    await screen.findByText('Active Center')

    fireEvent.change(screen.getByPlaceholderText('Search by Name...'), {
      target: { value: 'check' },
    })
    await vi.waitFor(() => {
      expect(lastCallArgs()).toMatchObject({ name: '%check%', offset: 0 })
    })

    fireEvent.change(screen.getByPlaceholderText('Search by External ID...'), {
      target: { value: 'EXT-1' },
    })
    await vi.waitFor(() => {
      expect(lastCallArgs()).toMatchObject({
        name: '%check%',
        externalId: 'EXT-1',
      })
    })
  })

  it('waits for typing to stop before searching', async () => {
    renderCenters()
    await screen.findByText('Active Center')
    const nameInput = screen.getByPlaceholderText('Search by Name...')

    for (const value of ['K', 'Ku', 'Kum', 'Kuma', 'Kumar']) {
      fireEvent.change(nameInput, { target: { value } })
    }
    await vi.waitFor(() => {
      expect(lastCallArgs()).toMatchObject({ name: '%Kumar%' })
    })

    const searchCalls = retrieveAll23Mock.mock.calls.filter(args => args[3])
    expect(searchCalls).toHaveLength(1)
  })

  it('disables paging until the new search has loaded', async () => {
    renderCenters()
    await screen.findByText('Active Center')
    const nextButton = screen.getByRole('button', { name: 'Next' })
    expect(nextButton).toHaveProperty('disabled', false)

    fireEvent.change(screen.getByPlaceholderText('Search by Name...'), {
      target: { value: 'check' },
    })
    expect(nextButton).toHaveProperty('disabled', true)

    await vi.waitFor(() => {
      expect(lastCallArgs()).toMatchObject({ name: '%check%' })
      expect(nextButton).toHaveProperty('disabled', false)
    })
  })

  it('hides closed centers until Show Closed Centers is ticked', async () => {
    renderCenters()
    await screen.findByText('Active Center')

    expect(screen.getByText('Pending Center')).toBeTruthy()
    expect(screen.queryByText('Closed Center')).toBeNull()

    fireEvent.click(screen.getByLabelText('Show Closed Centers'))

    expect(screen.getByText('Closed Center')).toBeTruthy()
  })

  it('sorts by name on the server: asc, then desc, then no sort', async () => {
    renderCenters()
    await screen.findByText('Active Center')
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
      expect(lastCallArgs()).toMatchObject({ orderBy: '', sortOrder: '' })
    })
  })

  it('goes back to page 1 when sorting by office name', async () => {
    renderCenters()
    await screen.findByText('Active Center')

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

  it('opens the bulk import page for centers from Import Center', async () => {
    render(
      <MemoryRouter initialEntries={['/centers']}>
        <Routes>
          <Route path="/centers" element={<Centers />} />
          <Route
            path="/organization/bulk-import/centers"
            element={<div>Bulk import centers page</div>}
          />
        </Routes>
      </MemoryRouter>
    )

    fireEvent.click(
      await screen.findByRole('button', { name: 'Import Center' })
    )

    expect(await screen.findByText('Bulk import centers page')).toBeTruthy()
  })
})
