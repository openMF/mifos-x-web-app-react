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
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import en from '@/locales/en-US/accounting.json'
import es from '@/locales/es-ES/accounting.json'
import fr from '@/locales/fr-FR/accounting.json'
import it_ from '@/locales/it-IT/accounting.json'

const api = vi.hoisted(() => ({
  retrieveAll1: vi.fn(),
  retrieveOffices: vi.fn(),
  retrieveAllAccounts: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  JournalEntriesApi: class {
    retrieveAll1 = api.retrieveAll1
  },
  OfficesApi: class {
    retrieveOffices = api.retrieveOffices
  },
  GeneralLedgerAccountApi: class {
    retrieveAllAccounts = api.retrieveAllAccounts
  },
}))

import SearchJournalEntry from '../SearchJournalEntry'

const TOTAL = 210

const entry = (id: number) => ({
  id,
  officeName: 'Head Office',
  transactionId: `txn${id}`,
  transactionDate: [2026, 12, 30],
  submittedOnDate: [2027, 1, 1],
  glAccountName: 'Cash',
  glAccountCode: '1001',
  glAccountType: { value: 'ASSET' },
  entryType: { value: 'DEBIT' },
  amount: 1,
  createdByUserName: 'mifos',
  currency: { code: 'USD', decimalPlaces: 2 },
})

/** The arguments of a journal entries request, by name. */
const named = (args: unknown[] = []) => {
  const [
    officeId,
    glAccountId,
    manualEntriesOnly,
    fromDate,
    toDate,
    submittedOnDateFrom,
    submittedOnDateTo,
    transactionId,
    ,
    offset,
    limit,
    orderBy,
    sortOrder,
    locale,
    dateFormat,
  ] = args
  return {
    officeId,
    glAccountId,
    manualEntriesOnly,
    fromDate,
    toDate,
    submittedOnDateFrom,
    submittedOnDateTo,
    transactionId,
    offset,
    limit,
    orderBy,
    sortOrder,
    locale,
    dateFormat,
  }
}

const lastRequest = () => named(api.retrieveAll1.mock.lastCall)

/** A page of 210 entries. Like Fineract, the ten oldest unless asked. */
const servePage = (...args: unknown[]) => {
  const { offset = 0, limit = 10, sortOrder } = named(args)
  const ids = Array.from({ length: TOTAL }, (_, i) =>
    sortOrder === 'DESC' ? TOTAL - i : i + 1
  ).slice(Number(offset), Number(offset) + Number(limit))
  return Promise.resolve({
    data: { totalFilteredRecords: TOTAL, pageItems: ids.map(entry) },
  })
}

const renderPage = async () => {
  // Waits for the offices and the GL accounts too
  await act(async () => {
    render(
      <MemoryRouter>
        <SearchJournalEntry />
      </MemoryRouter>
    )
  })
}

const pick = async (field: string, option: string) => {
  fireEvent.keyDown(screen.getByRole('combobox', { name: field }), {
    key: 'Enter',
  })
  const choice = await screen.findByRole('option', { name: option })
  await act(async () => {
    fireEvent.click(choice)
  })
}

const type = (field: string, value: string) =>
  fireEvent.change(screen.getByLabelText(field), { target: { value } })

const click = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }))

describe('SearchJournalEntry', () => {
  beforeEach(() => {
    api.retrieveAll1.mockImplementation(servePage)
    api.retrieveOffices.mockResolvedValue({
      data: [{ id: 1, name: 'Head Office' }],
    })
    api.retrieveAllAccounts.mockResolvedValue({
      data: [{ id: 7, name: 'Cash', glCode: '1001' }],
    })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    Object.values(api).forEach(mock => mock.mockReset())
  })

  it('shows the newest entries first and counts all of them', async () => {
    await renderPage()

    expect(await screen.findByText('txn210')).toBeTruthy()
    expect(screen.getByText('txn201')).toBeTruthy()
    expect(screen.queryByText('txn200')).toBeNull()
    expect(
      screen.getByText('Showing 10 of 210 items • Page 1 of 21')
    ).toBeTruthy()
  })

  it('reads the next page from Fineract', async () => {
    await renderPage()
    await screen.findByText('txn210')

    click('Next')

    expect(await screen.findByText('txn200')).toBeTruthy()
    expect(screen.queryByText('txn210')).toBeNull()
    expect(
      screen.getByText('Showing 10 of 210 items • Page 2 of 21')
    ).toBeTruthy()
  })

  it('goes back to the first page when the page size changes', async () => {
    await renderPage()
    await screen.findByText('txn210')
    click('Next')
    await screen.findByText('txn200')

    await pick('Items per page', '50')

    expect(await screen.findByText('txn161')).toBeTruthy()
    expect(
      screen.getByText('Showing 50 of 210 items • Page 1 of 5')
    ).toBeTruthy()
  })

  it('sends every filter to Fineract', async () => {
    await renderPage()
    await screen.findByText('txn210')

    await pick('Office', 'Head Office')
    await pick('GL Account', 'Cash (1001)')
    await pick('Entry Type', 'Manual entries')
    type('Transaction ID', ' a39a1c209753 ')
    type('Transaction Date From', '2026-12-01')
    type('Transaction Date To', '2026-12-31')
    type('Submitted On From', '2026-12-02')
    type('Submitted On To', '2027-01-01')
    click('Search')

    await waitFor(() =>
      expect(lastRequest()).toEqual({
        officeId: 1,
        glAccountId: 7,
        manualEntriesOnly: true,
        fromDate: { fromDate: '2026-12-01' },
        toDate: { toDate: '2026-12-31' },
        submittedOnDateFrom: { submittedOnDateFrom: '2026-12-02' },
        submittedOnDateTo: { submittedOnDateTo: '2027-01-01' },
        transactionId: 'a39a1c209753',
        offset: 0,
        limit: 10,
        orderBy: 'id',
        sortOrder: 'DESC',
        locale: 'en',
        dateFormat: 'yyyy-MM-dd',
      })
    )
  })

  it('searches from the first page, not the page that was open', async () => {
    await renderPage()
    await screen.findByText('txn210')
    click('Next')
    await screen.findByText('txn200')

    type('Transaction ID', 'txn5')
    click('Search')

    await waitFor(() =>
      expect(lastRequest()).toMatchObject({ transactionId: 'txn5', offset: 0 })
    )
  })

  it('offers the GL accounts that no longer take manual entries too', async () => {
    await renderPage()

    // Their old entries are still in the ledger, so only the usage is limited.
    expect(api.retrieveAllAccounts).toHaveBeenCalledWith(
      undefined,
      undefined,
      1
    )
  })

  it('sends an end date with a submitted start date', async () => {
    await renderPage()
    await screen.findByText('txn210')

    type('Submitted On From', '2026-12-29')
    click('Search')

    // Fineract finds nothing when it gets the start date alone.
    await waitFor(() =>
      expect(lastRequest()).toMatchObject({
        submittedOnDateFrom: { submittedOnDateFrom: '2026-12-29' },
        submittedOnDateTo: { submittedOnDateTo: '9999-12-31' },
      })
    )
  })

  it.each([
    ['Transaction Date From', 'Transaction Date To'],
    ['Submitted On From', 'Submitted On To'],
  ])('does not search when %s is after %s', async (from, to) => {
    await renderPage()
    await screen.findByText('txn210')
    const requests = api.retrieveAll1.mock.calls.length

    type(from, '2026-12-31')
    type(to, '2026-12-01')
    click('Search')

    expect((await screen.findByRole('alert')).textContent).toBe(
      'The start date must be on or before the end date.'
    )
    expect(api.retrieveAll1).toHaveBeenCalledTimes(requests)
  })

  it('shows every entry again after Reset', async () => {
    await renderPage()
    await screen.findByText('txn210')
    await pick('Office', 'Head Office')
    type('Transaction ID', 'txn5')
    click('Search')
    await waitFor(() => expect(lastRequest().officeId).toBe(1))

    click('Reset')

    await waitFor(() =>
      expect(lastRequest()).toMatchObject({
        officeId: undefined,
        transactionId: undefined,
        offset: 0,
      })
    )
    expect(
      screen.getByLabelText<HTMLInputElement>('Transaction ID').value
    ).toBe('')
  })

  it('says so when no entry matches', async () => {
    api.retrieveAll1.mockResolvedValue({
      data: { totalFilteredRecords: 0, pageItems: [] },
    })
    await renderPage()

    expect(await screen.findByText('No journal entries found.')).toBeTruthy()
  })

  it('shows an error, not an empty ledger, and can search again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    api.retrieveAll1.mockRejectedValueOnce(new Error('down'))
    await renderPage()

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Could not load the journal entries.'
    )
    expect(screen.queryByText('No journal entries found.')).toBeNull()

    click('Search')

    expect(await screen.findByText('txn210')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('keeps the newer search when an older reply arrives late', async () => {
    let replyLate: (value: unknown) => void = () => {}
    api.retrieveAll1.mockReturnValueOnce(
      new Promise(resolve => {
        replyLate = resolve
      })
    )
    await renderPage()
    api.retrieveAll1.mockResolvedValueOnce({
      data: { totalFilteredRecords: 1, pageItems: [entry(5)] },
    })
    type('Transaction ID', 'txn5')
    click('Search')
    await screen.findByText('txn5')

    replyLate({ data: { totalFilteredRecords: 1, pageItems: [entry(99)] } })
    await act(async () => {})

    expect(screen.queryByText('txn99')).toBeNull()
    expect(screen.getByText('txn5')).toBeTruthy()
  })

  it('still lists the entries when the offices cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    api.retrieveOffices.mockRejectedValue(new Error('not allowed'))
    await renderPage()

    expect(await screen.findByText('txn210')).toBeTruthy()
  })

  it.each([
    ['es-ES', es],
    ['fr-FR', fr],
    ['it-IT', it_],
  ])('has every filter text in %s', (_locale, catalogue) => {
    const keys = (texts: object) =>
      Object.keys(
        (texts as { journalEntrySearch?: object }).journalEntrySearch ?? {}
      )

    expect(keys(en).length).toBeGreaterThan(0)
    expect(keys(catalogue)).toEqual(keys(en))
  })
})
