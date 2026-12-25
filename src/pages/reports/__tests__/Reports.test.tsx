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
  within,
} from '@testing-library/react'
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const REPORTS = vi.hoisted(() =>
  [
    { id: 1, reportName: 'Client Listing', reportCategory: 'Client' },
    { id: 2, reportName: 'Client Loans Listing', reportCategory: 'Client' },
    { id: 3, reportName: 'Loans Awaiting Disbursal', reportCategory: 'Loan' },
    { id: 4, reportName: 'Active Loans - Summary', reportCategory: 'Loan' },
    { id: 5, reportName: 'Active Loans - Details', reportCategory: 'Loan' },
    { id: 6, reportName: 'Funds Disbursed', reportCategory: 'Fund' },
    { id: 7, reportName: 'Trial Balance', reportCategory: 'Accounting' },
    { id: 8, reportName: 'Savings Summary', reportCategory: 'Savings' },
  ].map(report => ({ ...report, reportType: 'Table' }))
)

/** What the next report list request returns. */
const api = vi.hoisted(() => ({ reports: [] as unknown[] }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ReportsApi: class {
    retrieveReportList = vi.fn(() => Promise.resolve({ data: api.reports }))
  },
}))

import Reports from '../Reports'

const KEY = 'mifosx.reports.pinned.default.mifos'

const RunPage = () => <p>Running {useParams().reportName}</p>

const renderReports = (path = '/reports') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/reports" element={<Reports />} />
        <Route path="/reports/:category" element={<Reports />} />
        <Route path="/reports/run/:reportName" element={<RunPage />} />
      </Routes>
    </MemoryRouter>
  )

const pin = (ids: number[]) => localStorage.setItem(KEY, JSON.stringify(ids))
const stored = () => JSON.parse(localStorage.getItem(KEY) ?? 'null')
const pinnedSection = () => screen.queryByRole('region', { name: 'Pinned' })

describe('Reports pinning', () => {
  beforeEach(() => {
    api.reports = REPORTS
    localStorage.clear()
    localStorage.setItem('mifosTenant', 'default')
    localStorage.setItem(
      'mifosUser',
      JSON.stringify({ userId: 1, username: 'mifos' })
    )
  })

  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('shows no Pinned section when nothing is pinned', async () => {
    renderReports()
    await screen.findByText('Client Listing')

    expect(pinnedSection()).toBeNull()
  })

  it('pins a report into the Pinned section', async () => {
    renderReports()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Pin Client Listing' })
    )

    const section = await screen.findByRole('region', { name: 'Pinned' })
    expect(within(section).getByText('Client Listing')).toBeTruthy()
    expect(within(section).getByText('1 / 6')).toBeTruthy()
    expect(stored()).toEqual([1])
  })

  it('does not run the report when its pin is clicked', async () => {
    renderReports()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Pin Client Listing' })
    )

    expect(screen.queryByText(/^Running/)).toBeNull()
  })

  it('keeps pins after a reload', async () => {
    pin([3])
    renderReports()

    const section = await screen.findByRole('region', { name: 'Pinned' })
    expect(within(section).getByText('Loans Awaiting Disbursal')).toBeTruthy()
    const buttons = screen.getAllByRole('button', {
      name: 'Pin Loans Awaiting Disbursal',
    })
    expect(buttons).toHaveLength(2)
    expect(buttons.map(b => b.getAttribute('aria-pressed'))).toEqual([
      'true',
      'true',
    ])
  })

  it('keeps a pinned card when the search hides its row', async () => {
    pin([1])
    renderReports()
    await screen.findByRole('region', { name: 'Pinned' })

    fireEvent.change(screen.getByPlaceholderText('Search reports...'), {
      target: { value: 'Trial' },
    })

    const section = await screen.findByRole('region', { name: 'Pinned' })
    expect(within(section).getByText('Client Listing')).toBeTruthy()
    expect(screen.getAllByText('Client Listing')).toHaveLength(1)
  })

  it('disables pinning a seventh report', async () => {
    pin([1, 2, 3, 4, 5, 6])
    renderReports()

    // aria-disabled, not disabled: a disabled button shows no tooltip, and
    // the tooltip is what tells the officer why it does nothing.
    const button = await screen.findByRole('button', {
      name: 'Pin Trial Balance',
    })
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.getAttribute('title')).toBe(
      'You can pin up to 6 reports. Unpin one first.'
    )

    fireEvent.click(button)

    expect(stored()).toEqual([1, 2, 3, 4, 5, 6])
    expect(screen.queryByText(/^Running/)).toBeNull()
  })

  it('unpins from the card', async () => {
    pin([1])
    renderReports()
    const section = await screen.findByRole('region', { name: 'Pinned' })

    fireEvent.click(
      within(section).getByRole('button', { name: 'Pin Client Listing' })
    )

    await waitFor(() => expect(pinnedSection()).toBeNull())
    expect(stored()).toEqual([])
  })

  it('moves focus to the next pinned card after unpinning', async () => {
    pin([1, 3])
    renderReports()
    const section = await screen.findByRole('region', { name: 'Pinned' })

    fireEvent.click(
      within(section).getByRole('button', { name: 'Pin Client Listing' })
    )

    await waitFor(() =>
      expect(document.activeElement).toBe(
        within(section).getByRole('button', {
          name: 'Pin Loans Awaiting Disbursal',
        })
      )
    )
  })

  it('moves focus to the search after unpinning the last card', async () => {
    pin([1])
    renderReports()
    const section = await screen.findByRole('region', { name: 'Pinned' })

    fireEvent.click(
      within(section).getByRole('button', { name: 'Pin Client Listing' })
    )

    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByPlaceholderText('Search reports...')
      )
    )
  })

  it('runs a pinned report from its card', async () => {
    pin([7])
    renderReports()
    const section = await screen.findByRole('region', { name: 'Pinned' })

    fireEvent.click(within(section).getByRole('button', { name: /Run/ }))

    expect(await screen.findByText('Running Trial Balance')).toBeTruthy()
  })

  it('shows only the category pins on a category page', async () => {
    pin([1, 3])
    renderReports('/reports/loan')

    const section = await screen.findByRole('region', { name: 'Pinned' })
    expect(within(section).getByText('Loans Awaiting Disbursal')).toBeTruthy()
    expect(within(section).queryByText('Client Listing')).toBeNull()
    expect(within(section).getByText('2 / 6')).toBeTruthy()
  })

  it('drops pins of reports that no longer exist', async () => {
    pin([1, 99])
    renderReports()
    await screen.findByRole('region', { name: 'Pinned' })

    await waitFor(() => expect(stored()).toEqual([1]))
  })

  it('drops deleted pins on a category page too', async () => {
    pin([1, 3, 99])
    renderReports('/reports/loan')
    await screen.findByRole('region', { name: 'Pinned' })

    await waitFor(() => expect(stored()).toEqual([1, 3]))
  })

  it('keeps pins when the report list comes back empty', async () => {
    api.reports = []
    pin([1, 3])
    renderReports()
    await screen.findByText('No reports found.')

    expect(stored()).toEqual([1, 3])
  })
})
