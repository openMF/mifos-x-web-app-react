/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  retrieveAllAccountingRules: vi.fn(),
  createGLJournalEntry: vi.fn(),
}))

const RULES = vi.hoisted(() => [
  {
    id: 1,
    name: 'Cash Collection (single)',
    debitAccounts: [{ id: 1, name: 'Cash in Hand' }],
    creditAccounts: [{ id: 3, name: 'Fee Income' }],
  },
  {
    id: 4,
    name: 'Split Collection (multiple debits)',
    allowMultipleDebitEntries: true,
    allowMultipleCreditEntries: false,
    debitAccounts: [
      { id: 1, name: 'Cash in Hand' },
      { id: 2, name: 'Bank Account' },
    ],
    creditAccounts: [
      { id: 3, name: 'Fee Income' },
      { id: 4, name: 'Interest Income' },
    ],
  },
  {
    id: 5,
    name: 'Split Income (multiple credits)',
    allowMultipleDebitEntries: false,
    allowMultipleCreditEntries: true,
    debitAccounts: [{ id: 1, name: 'Cash in Hand' }],
    creditAccounts: [
      { id: 3, name: 'Fee Income' },
      { id: 4, name: 'Interest Income' },
    ],
  },
])

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  OfficesApi: class {
    retrieveOffices = vi
      .fn()
      .mockResolvedValue({ data: [{ id: 1, name: 'Head Office' }] })
  },
  CurrencyApi: class {
    retrieveCurrencies = vi.fn().mockResolvedValue({
      data: {
        selectedCurrencyOptions: [{ code: 'USD', displayLabel: 'US Dollar' }],
      },
    })
  },
  PaymentTypeApi: class {
    getAllPaymentTypes = vi.fn().mockResolvedValue({ data: [] })
  },
  AccountingRulesApi: class {
    retrieveAllAccountingRules = api.retrieveAllAccountingRules
  },
  JournalEntriesApi: class {
    createGLJournalEntry = api.createGLJournalEntry
  },
}))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { toast } from 'sonner'

import FrequentPostings from '../FrequentPostings'

const renderPage = () => {
  api.retrieveAllAccountingRules.mockResolvedValue({ data: RULES })
  api.createGLJournalEntry.mockResolvedValue({ data: {} })
  return render(
    <MemoryRouter>
      <FrequentPostings />
    </MemoryRouter>
  )
}

/** Opens the n-th select with this label and picks an option. */
const choose = async (label: string, option: string, nth = 0) => {
  const select = (await screen.findAllByRole('combobox', { name: label }))[nth]
  fireEvent.pointerDown(select, { button: 0, pointerType: 'mouse' })
  fireEvent.click(await screen.findByRole('option', { name: option }))
}

const debitSelects = () =>
  screen.queryAllByRole('combobox', { name: 'Affected GL Entry (Debit) *' })
const creditSelects = () =>
  screen.queryAllByRole('combobox', { name: 'Affected GL Entry (Credit) *' })

describe('FrequentPostings lines', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('requests the accounting rules with their accounts', async () => {
    renderPage()
    await screen.findAllByRole('combobox', { name: 'Accounting Rule *' })

    // Rules that list accounts by tag only send their accounts with this.
    expect(api.retrieveAllAccountingRules).toHaveBeenCalledWith({
      params: { associations: 'all' },
    })
  })

  it('offers no extra lines for a single-entry rule', async () => {
    renderPage()
    await choose('Accounting Rule *', 'Cash Collection (single)')

    expect(debitSelects()).toHaveLength(1)
    expect(creditSelects()).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Add debit line' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add credit line' })).toBeNull()
  })

  it('adds and removes debit lines when the rule allows it', async () => {
    renderPage()
    await choose('Accounting Rule *', 'Split Collection (multiple debits)')

    // The rule allows several debits but only one credit.
    expect(screen.queryByRole('button', { name: 'Add credit line' })).toBeNull()
    const add = screen.getByRole('button', { name: 'Add debit line' })
    fireEvent.click(add)
    fireEvent.click(add)
    expect(debitSelects()).toHaveLength(3)

    fireEvent.click(screen.getByRole('button', { name: 'Remove debit line 2' }))

    expect(debitSelects()).toHaveLength(2)
    expect(creditSelects()).toHaveLength(1)
    expect(
      screen.queryByRole('button', { name: 'Remove debit line 1' })
    ).toBeNull()
  })

  it('starts again with one line of each when the rule changes', async () => {
    renderPage()
    await choose('Accounting Rule *', 'Split Collection (multiple debits)')
    fireEvent.click(screen.getByRole('button', { name: 'Add debit line' }))
    expect(debitSelects()).toHaveLength(2)

    await choose('Accounting Rule *', 'Cash Collection (single)')

    expect(debitSelects()).toHaveLength(1)
  })

  it('moves focus to the previous line after removing one', async () => {
    renderPage()
    await choose('Accounting Rule *', 'Split Collection (multiple debits)')
    fireEvent.click(screen.getByRole('button', { name: 'Add debit line' }))

    fireEvent.click(screen.getByRole('button', { name: 'Remove debit line 2' }))

    expect(document.activeElement).toBe(screen.getByLabelText('Debit Amount *'))
  })

  /** Fills everything but the lines, for the submit tests. */
  const fillHeader = async (
    container: HTMLElement,
    rule = 'Split Collection (multiple debits)'
  ) => {
    await choose('Office *', 'Head Office')
    await choose('Accounting Rule *', rule)
    await choose('Currency *', 'US Dollar')
    fireEvent.change(container.querySelector('input[type="date"]')!, {
      target: { value: '2026-12-24' },
    })
  }

  it('does not send a line without an account or amount', async () => {
    const { container } = renderPage()
    await fillHeader(container)
    fireEvent.change(screen.getByLabelText('Debit Amount *'), {
      target: { value: '100' },
    })
    fireEvent.change(screen.getByLabelText('Credit Amount *'), {
      target: { value: '100' },
    })
    // The added line keeps no account and no amount.
    fireEvent.click(screen.getByRole('button', { name: 'Add debit line' }))

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(toast.error).toHaveBeenCalledWith(
      'Please fill in all required fields.'
    )
    expect(api.createGLJournalEntry).not.toHaveBeenCalled()
  })

  it.each([
    // Read as 40 by parseFloat, which would still balance against 100.
    ['with a comma', '40,50'],
    ['with a suffix', '40abc'],
    ['without digits', '.'],
    ['with a minus sign', '-40'],
    ['with a plus sign', '+40'],
    ['with an exponent', '4e1'],
    ['too large for a number', '2' + '0'.repeat(308)],
  ])('does not send an amount %s', async (_, amount) => {
    const { container } = renderPage()
    await fillHeader(container)
    fireEvent.click(screen.getByRole('button', { name: 'Add debit line' }))
    await choose('Affected GL Entry (Debit) *', 'Bank Account', 1)
    const debitAmounts = screen.getAllByLabelText('Debit Amount *')
    fireEvent.change(debitAmounts[0], { target: { value: '60' } })
    fireEvent.change(debitAmounts[1], { target: { value: amount } })
    fireEvent.change(screen.getByLabelText('Credit Amount *'), {
      target: { value: '100' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(toast.error).toHaveBeenCalledWith(
      'Please fill in all required fields.'
    )
    expect(api.createGLJournalEntry).not.toHaveBeenCalled()
  })

  it.each([
    ['.5', 0.5],
    ['40.', 40],
    ['40.50', 40.5],
  ])('sends the amount %s as %d', async (typed, amount) => {
    const { container } = renderPage()
    await fillHeader(container)
    fireEvent.change(screen.getByLabelText('Debit Amount *'), {
      target: { value: typed },
    })
    fireEvent.change(screen.getByLabelText('Credit Amount *'), {
      target: { value: typed },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await vi.waitFor(() => expect(api.createGLJournalEntry).toHaveBeenCalled())
    const payload = api.createGLJournalEntry.mock.calls[0][1]
    expect(payload.debits).toEqual([{ glAccountId: 1, amount }])
    expect(payload.credits).toEqual([{ glAccountId: 3, amount }])
  })

  it('says so when Fineract refuses the entry', async () => {
    const { container } = renderPage()
    api.createGLJournalEntry.mockRejectedValue(new Error('400'))
    await fillHeader(container)
    fireEvent.change(screen.getByLabelText('Debit Amount *'), {
      target: { value: '100' },
    })
    fireEvent.change(screen.getByLabelText('Credit Amount *'), {
      target: { value: '90' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Couldn't create the journal entry."
      )
    )
  })

  it('sends every debit and credit line', async () => {
    const { container } = renderPage()
    await choose('Office *', 'Head Office')
    await choose('Accounting Rule *', 'Split Collection (multiple debits)')
    await choose('Currency *', 'US Dollar')
    fireEvent.click(screen.getByRole('button', { name: 'Add debit line' }))
    await choose('Affected GL Entry (Debit) *', 'Bank Account', 1)

    const debitAmounts = screen.getAllByLabelText('Debit Amount *')
    fireEvent.change(debitAmounts[0], { target: { value: '60' } })
    fireEvent.change(debitAmounts[1], { target: { value: '40' } })
    fireEvent.change(screen.getByLabelText('Credit Amount *'), {
      target: { value: '100' },
    })
    fireEvent.change(container.querySelector('input[type="date"]')!, {
      target: { value: '2026-12-24' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await vi.waitFor(() => expect(api.createGLJournalEntry).toHaveBeenCalled())
    const payload = api.createGLJournalEntry.mock.calls[0][1]
    expect(payload.debits).toEqual([
      { glAccountId: 1, amount: 60 },
      { glAccountId: 2, amount: 40 },
    ])
    expect(payload.credits).toEqual([{ glAccountId: 3, amount: 100 }])
  })

  it('sends every added credit line', async () => {
    const { container } = renderPage()
    await fillHeader(container, 'Split Income (multiple credits)')
    fireEvent.click(screen.getByRole('button', { name: 'Add credit line' }))
    await choose('Affected GL Entry (Credit) *', 'Interest Income', 1)

    fireEvent.change(screen.getByLabelText('Debit Amount *'), {
      target: { value: '100' },
    })
    const creditAmounts = screen.getAllByLabelText('Credit Amount *')
    fireEvent.change(creditAmounts[0], { target: { value: '70' } })
    fireEvent.change(creditAmounts[1], { target: { value: '30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await vi.waitFor(() => expect(api.createGLJournalEntry).toHaveBeenCalled())
    const payload = api.createGLJournalEntry.mock.calls[0][1]
    expect(payload.debits).toEqual([{ glAccountId: 1, amount: 100 }])
    expect(payload.credits).toEqual([
      { glAccountId: 3, amount: 70 },
      { glAccountId: 4, amount: 30 },
    ])
  })
})
