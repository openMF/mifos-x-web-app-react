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
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { retrieveAuditEntriesMock, retrieveAuditSearchTemplateMock } =
  vi.hoisted(() => ({
    retrieveAuditEntriesMock: vi.fn(),
    retrieveAuditSearchTemplateMock: vi.fn(),
  }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  AuditsApi: class {
    retrieveAuditEntries = retrieveAuditEntriesMock
    retrieveAuditSearchTemplate = retrieveAuditSearchTemplateMock
  },
}))

import AuditTrails from '../AuditTrails'

const LOAD_ERROR = 'Failed to load audit trails.'
const EMPTY = 'No audit entries match these filters.'
const DATE_ERROR = 'From Date must be on or before To Date.'

// Positions of the arguments in retrieveAuditEntries
const RESOURCE_ID_ARG = 2
const OFFSET_ARG = 18

const pageOf = (id: number, totalFilteredRecords = 1) => ({
  data: { totalFilteredRecords, pageItems: [{ id, maker: `maker-${id}` }] },
})

const renderPage = () =>
  render(
    <MemoryRouter>
      <AuditTrails />
    </MemoryRouter>
  )

const click = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }))

const renderFailedPage = async () => {
  retrieveAuditEntriesMock.mockRejectedValueOnce(new Error('Network Error'))
  renderPage()
  await screen.findByText(LOAD_ERROR)
}

describe('AuditTrails', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    retrieveAuditSearchTemplateMock.mockResolvedValue({ data: {} })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    retrieveAuditEntriesMock.mockReset()
    retrieveAuditSearchTemplateMock.mockReset()
  })

  it('shows only the error when the read fails', async () => {
    await renderFailedPage()

    expect(screen.queryByText(EMPTY)).toBeNull()
    expect(screen.queryByText(/0 entries/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
  })

  it('shows the empty text, without a Retry, when nothing matches', async () => {
    retrieveAuditEntriesMock.mockResolvedValue({
      data: { totalFilteredRecords: 0, pageItems: [] },
    })
    renderPage()

    expect(await screen.findByText(EMPTY)).toBeTruthy()
    expect(screen.queryByText(LOAD_ERROR)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
  })

  it.each(['Retry', 'Search', 'Reset'])(
    'reads again on %s after a failed read, with the filters unchanged',
    async button => {
      await renderFailedPage()
      retrieveAuditEntriesMock.mockResolvedValue(pageOf(42))

      click(button)

      expect(await screen.findByText('maker-42')).toBeTruthy()
      expect(screen.queryByText(LOAD_ERROR)).toBeNull()
      expect(retrieveAuditEntriesMock).toHaveBeenCalledTimes(2)
    }
  )

  it('retries the page and the filters that failed', async () => {
    retrieveAuditEntriesMock.mockResolvedValue(pageOf(1, 25))
    renderPage()
    await screen.findByText('maker-1')

    fireEvent.change(screen.getByLabelText('Resource ID'), {
      target: { value: '7' },
    })
    click('Search')
    await waitFor(() =>
      expect(retrieveAuditEntriesMock).toHaveBeenCalledTimes(2)
    )
    await screen.findByText('maker-1')

    retrieveAuditEntriesMock.mockRejectedValueOnce(new Error('Network Error'))
    click('Next')
    await screen.findByText(LOAD_ERROR)

    retrieveAuditEntriesMock.mockResolvedValue(pageOf(11, 25))
    click('Retry')

    expect(await screen.findByText('maker-11')).toBeTruthy()
    const retried = retrieveAuditEntriesMock.mock.lastCall!
    expect(retried[RESOURCE_ID_ARG]).toBe(7)
    expect(retried[OFFSET_ARG]).toBe(10)
  })

  it('sends one request when Search also goes back to the first page', async () => {
    retrieveAuditEntriesMock.mockResolvedValue(pageOf(1, 25))
    renderPage()
    await screen.findByText('maker-1')
    click('Next')
    await screen.findByText(/Page 2 of 3/)
    await screen.findByText('maker-1')
    retrieveAuditEntriesMock.mockClear()

    click('Search')

    await screen.findByText(/Page 1 of 3/)
    await screen.findByText('maker-1')
    expect(retrieveAuditEntriesMock).toHaveBeenCalledTimes(1)
    expect(retrieveAuditEntriesMock.mock.lastCall![OFFSET_ARG]).toBe(0)
  })

  it('keeps Retry when a wrong date range is searched after a failed read', async () => {
    await renderFailedPage()
    fireEvent.change(screen.getByLabelText('From Date'), {
      target: { value: '2026-12-30' },
    })
    fireEvent.change(screen.getByLabelText('To Date'), {
      target: { value: '2026-12-01' },
    })

    click('Search')

    expect(await screen.findByText(DATE_ERROR)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
    expect(screen.queryByText(EMPTY)).toBeNull()
    expect(retrieveAuditEntriesMock).toHaveBeenCalledTimes(1)

    // Retry reads the last valid filters, so the dates are still wrong
    retrieveAuditEntriesMock.mockResolvedValue(pageOf(42))
    click('Retry')
    expect(await screen.findByText('maker-42')).toBeTruthy()
    expect(screen.getByText(DATE_ERROR)).toBeTruthy()

    fireEvent.change(screen.getByLabelText('To Date'), {
      target: { value: '2026-12-31' },
    })
    click('Search')
    await waitFor(() => expect(screen.queryByText(DATE_ERROR)).toBeNull())
  })

  it('shows no entry count until a read has answered', async () => {
    await renderFailedPage()
    let answer: (value: unknown) => void = () => {}
    retrieveAuditEntriesMock.mockReturnValueOnce(
      new Promise(resolve => {
        answer = resolve
      })
    )

    click('Retry')

    expect(await screen.findByText('Loading...')).toBeTruthy()
    expect(screen.queryByText(/0 entries/)).toBeNull()

    answer(pageOf(42))
    expect(await screen.findByText(/1 entries/)).toBeTruthy()
  })
})
