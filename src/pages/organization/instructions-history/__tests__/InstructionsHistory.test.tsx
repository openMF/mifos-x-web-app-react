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
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import organization from '@/locales/en-US/organization.json'

const { retrieveAll20 } = vi.hoisted(() => ({ retrieveAll20: vi.fn() }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  StandingInstructionsHistoryApi: class {
    retrieveAll20 = retrieveAll20
  },
}))

import InstructionsHistory from '../InstructionsHistory'

const run = {
  fromClient: { id: 2, displayName: 'Asha Mwangi' },
  fromAccount: { id: 3, productName: 'SI Test Savings' },
  toClient: { id: 2, displayName: 'Asha Mwangi' },
  toAccount: { id: 4, productName: 'SI Test Savings' },
  amount: 1250.5,
  status: 'success',
  executionTime: '2026-12-14',
  errorLog: '',
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <InstructionsHistory />
    </MemoryRouter>
  )

const pick = (field: string, option: string) => {
  fireEvent.keyDown(screen.getByRole('combobox', { name: field }), {
    key: 'Enter',
  })
  fireEvent.click(screen.getByRole('option', { name: option }))
}

const type = (field: string, value: string) =>
  fireEvent.change(screen.getByLabelText(field), { target: { value } })

const searchButton = () =>
  screen.getByRole('button', { name: /Search Instructions/ })

/** The arguments of the last search, by name. */
const lastSearch = () => {
  const [
    ,
    offset,
    limit,
    orderBy,
    sortOrder,
    transferType,
    clientName,
    clientId,
    fromAccountId,
    fromAccountType,
    locale,
    dateFormat,
    fromDate,
    toDate,
  ] = retrieveAll20.mock.lastCall ?? []
  return {
    offset,
    limit,
    orderBy,
    sortOrder,
    transferType,
    clientName,
    clientId,
    fromAccountId,
    fromAccountType,
    locale,
    dateFormat,
    fromDate,
    toDate,
  }
}

describe('InstructionsHistory', () => {
  beforeAll(() => {
    if (!i18next.hasResourceBundle('en-US', 'organization')) {
      i18next.addResourceBundle('en-US', 'organization', organization)
    }
  })

  afterEach(() => {
    cleanup()
    retrieveAll20.mockReset()
  })

  it('sends the Fineract account type ids, the date format and the locale', async () => {
    retrieveAll20.mockResolvedValue({
      data: { pageItems: [], totalFilteredRecords: 0 },
    })
    renderPage()

    type('Client Id', '48')
    pick('Transfer Type', 'Loan Repayment')
    pick('Account Type', 'Savings Account')
    type('From Account ID', '7')
    type('From Date', '2026-12-01')
    type('To Date', '2026-12-14')
    fireEvent.click(searchButton())
    await screen.findByText('No standing instruction runs match this search.')

    expect(lastSearch()).toEqual({
      offset: 0,
      limit: 10,
      orderBy: 'atsih.id',
      sortOrder: 'ASC',
      transferType: 2,
      clientName: undefined,
      clientId: 48,
      fromAccountId: 7,
      fromAccountType: 2,
      locale: 'en',
      dateFormat: 'yyyy-MM-dd',
      fromDate: { fromDate: '2026-12-01' },
      toDate: { toDate: '2026-12-14' },
    })

    pick('Account Type', 'Loan Account')
    fireEvent.click(searchButton())
    await vi.waitFor(() => expect(retrieveAll20).toHaveBeenCalledTimes(2))
    expect(lastSearch().fromAccountType).toBe(1)
  })

  it('shows each run in the results table', async () => {
    retrieveAll20.mockResolvedValue({
      data: { pageItems: [run], totalFilteredRecords: 1 },
    })
    renderPage()

    fireEvent.click(searchButton())
    const table = await screen.findByRole('table')
    const cells = within(within(table).getAllByRole('row')[1])
      .getAllByRole('cell')
      .map(cell => cell.textContent)

    expect(cells).toEqual([
      'Asha Mwangi (2)',
      'SI Test Savings (3)',
      'Asha Mwangi (2)',
      'SI Test Savings (4)',
      expect.stringContaining('2026'),
      '1,250.5',
      'success',
      '',
    ])
  })

  it('shows the message Fineract sends back when the search fails', async () => {
    retrieveAll20.mockRejectedValue({
      response: {
        data: {
          errors: [
            { defaultUserMessage: 'The parameter `locale` is invalid.' },
          ],
        },
      },
    })
    renderPage()

    fireEvent.click(searchButton())

    expect((await screen.findByRole('alert')).textContent).toBe(
      'The parameter `locale` is invalid.'
    )
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('pages through the search that was run, not the edited form', async () => {
    retrieveAll20.mockResolvedValue({
      data: { pageItems: [run], totalFilteredRecords: 15 },
    })
    renderPage()

    type('Client Id', '2')
    fireEvent.click(searchButton())
    await screen.findByRole('table')
    type('Client Id', '99')

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await vi.waitFor(() => expect(lastSearch().offset).toBe(10))
    expect(lastSearch().clientId).toBe(2)
    expect(lastSearch().orderBy).toBe('atsih.id')
    expect(lastSearch().sortOrder).toBe('ASC')
    await vi.waitFor(() =>
      expect(screen.getByRole('button', { name: 'Next' })).toHaveProperty(
        'disabled',
        true
      )
    )
  })

  it('does not search with an id Number() would round', async () => {
    renderPage()

    type('From Account ID', '9007199254740993')
    fireEvent.click(searchButton())

    expect((await screen.findByRole('alert')).textContent).toBe(
      'From Account ID is too large to be an id.'
    )
    expect(retrieveAll20).not.toHaveBeenCalled()

    retrieveAll20.mockResolvedValue({ data: { pageItems: [] } })
    type('From Account ID', '9007199254740991')
    fireEvent.click(searchButton())
    await vi.waitFor(() =>
      expect(lastSearch().fromAccountId).toBe(9007199254740991)
    )
  })

  it('keeps only digits in the id fields', () => {
    retrieveAll20.mockResolvedValue({ data: {} })
    renderPage()

    type('Client Id', '4a8-')
    type('From Account ID', '1e3')

    expect(screen.getByLabelText('Client Id')).toHaveProperty('value', '48')
    expect(screen.getByLabelText('From Account ID')).toHaveProperty(
      'value',
      '13'
    )
  })
})
