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
import { toast, Toaster } from 'sonner'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import accounting from '@/locales/en-US/accounting.json'

const { createGLJournalEntry } = vi.hoisted(() => ({
  createGLJournalEntry: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  JournalEntriesApi: class {
    createGLJournalEntry = createGLJournalEntry
  },
  OfficesApi: class {
    retrieveOffices = async () => ({ data: [{ id: 1, name: 'Head Office' }] })
  },
  CurrencyApi: class {
    retrieveCurrencies = async () => ({
      data: {
        selectedCurrencyOptions: [{ code: 'USD', displayLabel: 'US Dollar' }],
      },
    })
  },
  PaymentTypeApi: class {
    getAllPaymentTypes = async () => ({ data: [] })
  },
  GeneralLedgerAccountApi: class {
    retrieveAllAccounts = async () => ({
      data: [
        { id: 7, name: 'Cash', glCode: '1001' },
        { id: 8, name: 'Fee Income', glCode: '4001' },
      ],
    })
  },
}))

import CreateJournalEntry from '../CreateJournalEntry'

/** Picks an option in the last select with this label, the newest line's. */
const pick = async (field: string, option: string) => {
  fireEvent.keyDown(screen.getAllByRole('combobox', { name: field }).at(-1)!, {
    key: 'Enter',
  })
  fireEvent.click(await screen.findByRole('option', { name: option }))
}

/**
 * Fills every required field, with one line for each of these amounts, and
 * submits the form.
 */
const submitWith = async (debits: string[], credits: string[]) => {
  createGLJournalEntry.mockResolvedValue({ data: {} })
  const { container } = render(
    <MemoryRouter initialEntries={['/accounting/journal-entries/create']}>
      <Routes>
        <Route
          path="/accounting/journal-entries/create"
          element={<CreateJournalEntry />}
        />
        <Route path="*" element={<p>Chart of accounts</p>} />
      </Routes>
      <Toaster />
    </MemoryRouter>
  )

  await pick('Office *', 'Head Office')
  await pick('Currency *', 'US Dollar')

  const [addDebit, addCredit] = container.querySelectorAll(
    '[data-icon="circle-plus"]'
  )
  for (const index of debits.keys()) {
    if (index > 0) fireEvent.click(addDebit)
    await pick('Affected GL Entry (Debit) *', 'Cash (1001)')
  }
  for (const index of credits.keys()) {
    if (index > 0) fireEvent.click(addCredit)
    await pick('Affected GL Entry (Credit) *', 'Fee Income (4001)')
  }

  // The debit lines come first on the page.
  const amounts = screen.getAllByPlaceholderText('Enter amount')
  expect(amounts).toHaveLength(debits.length + credits.length)
  for (const [index, value] of [...debits, ...credits].entries()) {
    fireEvent.change(amounts[index], { target: { value } })
  }
  fireEvent.change(container.querySelector('input[type="date"]')!, {
    target: { value: '2026-12-29' },
  })

  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
}

describe('CreateJournalEntry', () => {
  beforeAll(() => {
    i18next.addResourceBundle('en-US', 'accounting', accounting)
  })

  afterEach(() => {
    toast.dismiss()
    cleanup()
    createGLJournalEntry.mockReset()
  })

  it('posts the amounts as they were typed', async () => {
    await submitWith(['1250.75'], ['1250.75'])

    expect(await screen.findByText('Chart of accounts')).toBeTruthy()
    expect(createGLJournalEntry.mock.calls[0][1]).toMatchObject({
      debits: [{ glAccountId: 7, amount: 1250.75 }],
      credits: [{ glAccountId: 8, amount: 1250.75 }],
    })
  })

  it.each([
    // parseFloat reads this as 1 on both sides, which still balances.
    ['has a thousands separator', ['1,000'], ['1,000']],
    ['has a suffix', ['40abc'], ['40']],
    ['is empty', [''], ['']],
    ['is zero', ['50'], ['0']],
    ['is negative', ['-50'], ['-50']],
    ['is wrong on an added debit line', ['1000', '1,000'], ['1001']],
    ['is wrong on an added credit line', ['1001'], ['1000', '1,000']],
  ])('posts nothing when an amount %s', async (_case, debits, credits) => {
    await submitWith(debits, credits)

    expect(createGLJournalEntry).not.toHaveBeenCalled()
    expect(
      await screen.findByText(
        'Enter every amount as a plain number greater than zero, such as 1000.50.'
      )
    ).toBeTruthy()
  })
})
