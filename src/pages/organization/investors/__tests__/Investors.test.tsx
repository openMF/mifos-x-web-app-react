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
import i18next from 'i18next'
import { MemoryRouter } from 'react-router-dom'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import organization from '@/locales/en-US/organization.json'
import {
  clearAuthSession,
  commitPasswordSession,
  setBasicToken,
} from '@/lib/http-client'

const { searchInvestorData } = vi.hoisted(() => ({
  searchInvestorData: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ExternalAssetOwnersApi: class {
    searchInvestorData = searchInvestorData
  },
}))

import Investors from '../Investors'

const transfer = (id: string, overrides: Record<string, unknown> = {}) => ({
  transferId: 1,
  transferExternalId: id,
  status: 'PENDING',
  settlementDate: '2020-02-29',
  effectiveFrom: '2020-02-29',
  effectiveTo: '9999-12-31',
  purchasePriceRatio: '1.0',
  owner: { externalId: `owner-${id}` },
  loan: { loanId: 7, externalId: `loan-${id}` },
  details: { totalOutstanding: 15767.42 },
  ...overrides,
})

const page = (content: unknown[], totalElements = content.length) => ({
  data: { content, totalElements },
})

const renderPage = () =>
  render(
    <MemoryRouter>
      <Investors />
    </MemoryRouter>
  )

const lastRequest = () => {
  const calls = searchInvestorData.mock.calls
  return calls[calls.length - 1][0]
}

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

const openPageSizeMenu = () =>
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' })

const submit = () =>
  fireEvent.click(screen.getByRole('button', { name: /Search/ }))

describe('Investors', () => {
  beforeAll(() => {
    i18next.addResourceBundle('en-US', 'organization', organization)
  })
  beforeEach(() => {
    searchInvestorData.mockReset()
    clearAuthSession()
    commitPasswordSession({
      authKey: btoa('alice:synthetic-pass'),
      target: { server: 'https://localhost:8443', tenant: 'default' },
      user: { userId: 1, username: 'alice' },
    })
  })
  afterEach(() => {
    cleanup()
    clearAuthSession()
  })

  it('loads the first page of transfers on entry', async () => {
    searchInvestorData.mockResolvedValue(page([transfer('abc')]))
    renderPage()

    expect(await screen.findByText('abc')).toBeTruthy()
    expect(searchInvestorData).toHaveBeenCalledTimes(1)
    expect(lastRequest()).toEqual({ page: 0, size: 50, request: {} })
    expect(screen.getByText('owner-abc')).toBeTruthy()
    expect(screen.getByText('loan-abc')).toBeTruthy()
    expect(screen.getByText('15,767.42')).toBeTruthy()
  })

  it('keeps the order Fineract returns and asks for no sort', async () => {
    searchInvestorData.mockResolvedValue(
      page([
        transfer('newest', { transferId: 3 }),
        transfer('middle', { transferId: 2 }),
        transfer('oldest', { transferId: 1 }),
      ])
    )
    renderPage()

    await screen.findByText('newest')
    const ids = screen
      .getAllByRole('row')
      .slice(1)
      .map(row => row.querySelectorAll('td')[2].textContent)
    expect(ids).toEqual(['newest', 'middle', 'oldest'])
    expect(lastRequest().sorts).toBeUndefined()
  })

  it('shows a dash when a row has no details', async () => {
    searchInvestorData.mockResolvedValue(
      page([transfer('nodetails', { details: undefined })])
    )
    renderPage()

    await screen.findByText('nodetails')
    expect(
      screen.getAllByRole('row')[1].querySelectorAll('td')[8].textContent
    ).toBe('—')
  })

  it('searches with the trimmed text and the mapped dates', async () => {
    searchInvestorData.mockResolvedValue(page([transfer('abc')]))
    renderPage()
    await screen.findByText('abc')

    fill('Transfer, owner or loan external ID', '  abc ')
    fill('Effective Date From', '2020-02-01')
    fill('Effective Date To', '2020-02-29')
    fill('Settlement Date From', '2020-03-01')
    fill('Settlement Date To', '2020-03-31')
    submit()

    await waitFor(() => expect(searchInvestorData).toHaveBeenCalledTimes(2))
    expect(lastRequest()).toEqual({
      page: 0,
      size: 50,
      request: {
        text: 'abc',
        effectiveFromDate: '2020-02-01',
        effectiveToDate: '2020-02-29',
        submittedFromDate: '2020-03-01',
        submittedToDate: '2020-03-31',
      },
    })
  })

  it('refuses a range that ends before it starts and sends nothing', async () => {
    searchInvestorData.mockResolvedValue(page([transfer('abc')]))
    renderPage()
    await screen.findByText('abc')

    fill('Settlement Date From', '2020-03-31')
    fill('Settlement Date To', '2020-03-01')
    submit()

    expect((await screen.findByRole('alert')).textContent).toMatch(
      /Settlement Date To must be on or after/
    )
    expect(searchInvestorData).toHaveBeenCalledTimes(1)
  })

  it('pages with the submitted filters, not the ones being edited', async () => {
    searchInvestorData.mockResolvedValue(page([transfer('abc')], 120))
    renderPage()
    await screen.findByText('abc')

    fill('Transfer, owner or loan external ID', 'abc')
    submit()
    await waitFor(() => expect(searchInvestorData).toHaveBeenCalledTimes(2))

    fill('Transfer, owner or loan external ID', 'something else')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    await waitFor(() => expect(searchInvestorData).toHaveBeenCalledTimes(3))
    expect(lastRequest()).toEqual({
      page: 1,
      size: 50,
      request: { text: 'abc' },
    })
    expect(await screen.findByText(/120 transfers/)).toBeTruthy()
    expect(screen.getByText(/Page 2 of 3/)).toBeTruthy()
  })

  it('goes back to the first page on a new search', async () => {
    searchInvestorData.mockResolvedValue(page([transfer('abc')], 120))
    renderPage()
    await screen.findByText('abc')

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(lastRequest().page).toBe(1))
    await screen.findByText('abc')

    submit()
    await waitFor(() => expect(searchInvestorData).toHaveBeenCalledTimes(3))
    expect(lastRequest().page).toBe(0)
  })

  it('goes back to the first page when the page size changes', async () => {
    searchInvestorData.mockResolvedValue(page([transfer('abc')], 500))
    renderPage()
    await screen.findByText('abc')

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(lastRequest().page).toBe(1))
    await screen.findByText('abc')

    openPageSizeMenu()
    fireEvent.click(await screen.findByRole('option', { name: '100' }))

    await waitFor(() =>
      expect(lastRequest()).toMatchObject({ page: 0, size: 100 })
    )
  })

  it('has no Previous on the first page and no Next on the last', async () => {
    searchInvestorData.mockResolvedValue(page([transfer('abc')], 120))
    renderPage()
    await screen.findByText('abc')

    const previous = screen.getByRole('button', { name: 'Previous' })
    const next = screen.getByRole('button', { name: 'Next' })
    expect(previous.hasAttribute('disabled')).toBe(true)
    expect(next.hasAttribute('disabled')).toBe(false)

    // 120 transfers at 50 a page: pages 1, 2 and 3
    fireEvent.click(next)
    await waitFor(() => expect(lastRequest().page).toBe(1))
    await screen.findByText(/Page 2 of 3/)
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(lastRequest().page).toBe(2))
    await screen.findByText(/Page 3 of 3/)

    expect(
      screen.getByRole('button', { name: 'Next' }).hasAttribute('disabled')
    ).toBe(true)
    expect(
      screen.getByRole('button', { name: 'Previous' }).hasAttribute('disabled')
    ).toBe(false)
  })

  it('offers no further page when the results exactly fill one page', async () => {
    searchInvestorData.mockResolvedValue(page([transfer('abc')], 50))
    renderPage()

    expect(await screen.findByText(/Page 1 of 1/)).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Next' }).hasAttribute('disabled')
    ).toBe(true)
  })

  it('treats a response without a body as no results', async () => {
    searchInvestorData.mockResolvedValue({ data: {} })
    renderPage()

    expect(await screen.findByText('No data found')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
  })

  const withDetails = {
    totalPrincipalOutstanding: 15000,
    totalInterestOutstanding: 757.42,
    totalFeeChargesOutstanding: 3.5,
    totalPenaltyChargesOutstanding: 10,
    totalOutstanding: 15770.92,
    totalOverpaid: 2.25,
  }

  it('opens and closes the amounts of a transfer', async () => {
    searchInvestorData.mockResolvedValue(
      page([transfer('abc', { details: withDetails })])
    )
    renderPage()
    await screen.findByText('abc')

    expect(screen.queryByText('Principal Outstanding')).toBeNull()
    const toggle = screen.getByRole('button', { name: 'Details for abc' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(toggle)

    for (const [label, amount] of [
      ['Principal Outstanding', '15,000.00'],
      ['Interest Outstanding', '757.42'],
      ['Fees Outstanding', '3.50'],
      ['Penalties Outstanding', '10.00'],
      ['Overpaid', '2.25'],
    ]) {
      const term = screen.getByText(label)
      expect(term.nextElementSibling?.textContent).toBe(amount)
    }
    // The total is in the row and again in the opened amounts
    expect(screen.getAllByText('15,770.92')).toHaveLength(2)
    const hide = screen.getByRole('button', { name: 'Details for abc' })
    expect(hide.getAttribute('aria-expanded')).toBe('true')
    const controlled = document.getElementById(
      hide.getAttribute('aria-controls') ?? ''
    )
    expect(controlled?.textContent).toContain('Principal Outstanding')

    fireEvent.click(hide)

    expect(screen.queryByText('Principal Outstanding')).toBeNull()
    expect(screen.getAllByText('15,770.92')).toHaveLength(1)
  })

  it('has nothing to open for a transfer without details', async () => {
    searchInvestorData.mockResolvedValue(
      page([transfer('plain', { details: undefined })])
    )
    renderPage()
    await screen.findByText('plain')

    expect(screen.queryByRole('button', { name: /Details for/ })).toBeNull()
  })

  it('closes opened amounts when another page loads', async () => {
    searchInvestorData.mockResolvedValue(
      page([transfer('abc', { details: withDetails })], 120)
    )
    renderPage()
    await screen.findByText('abc')

    fireEvent.click(screen.getByRole('button', { name: 'Details for abc' }))
    await screen.findByText('Principal Outstanding')

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(lastRequest().page).toBe(1))

    await waitFor(() =>
      expect(screen.queryByText('Principal Outstanding')).toBeNull()
    )
    expect(
      screen
        .getByRole('button', { name: 'Details for abc' })
        .getAttribute('aria-expanded')
    ).toBe('false')
  })

  it('says "1 transfer", not "1 transfers"', async () => {
    searchInvestorData.mockResolvedValue(page([transfer('abc')], 1))
    renderPage()

    expect(await screen.findByText(/1 transfer •/)).toBeTruthy()
    expect(screen.queryByText(/1 transfers/)).toBeNull()
  })

  it('marks the offending range and ties it to the message', async () => {
    searchInvestorData.mockResolvedValue(page([transfer('abc')]))
    renderPage()
    await screen.findByText('abc')

    fill('Settlement Date From', '2020-03-31')
    fill('Settlement Date To', '2020-03-01')
    submit()

    const alert = await screen.findByRole('alert')
    expect(searchInvestorData.mock.calls[0][1].timeout).toBeGreaterThan(0)
    for (const label of ['Settlement Date From', 'Settlement Date To']) {
      const input = screen.getByLabelText(label)
      expect(input.getAttribute('aria-invalid')).toBe('true')
      expect(input.getAttribute('aria-describedby')).toBe(alert.id)
    }
    for (const label of ['Effective Date From', 'Effective Date To']) {
      const input = screen.getByLabelText(label)
      expect(input.getAttribute('aria-invalid')).toBeNull()
      expect(input.getAttribute('aria-describedby')).toBeNull()
    }
  })

  it('clears the range message once a date is changed', async () => {
    searchInvestorData.mockResolvedValue(page([transfer('abc')]))
    renderPage()
    await screen.findByText('abc')

    fill('Settlement Date From', '2020-03-31')
    fill('Settlement Date To', '2020-03-01')
    submit()
    await screen.findByRole('alert')

    fill('Settlement Date To', '2020-04-01')

    expect(screen.queryByRole('alert')).toBeNull()
    expect(
      screen.getByLabelText('Settlement Date To').getAttribute('aria-invalid')
    ).toBeNull()
  })

  it('keeps a submitted date error when a different field changes', async () => {
    searchInvestorData.mockResolvedValue(page([transfer('abc')]))
    renderPage()
    await screen.findByText('abc')
    fill('Settlement Date From', '2020-03-31')
    fill('Settlement Date To', '2020-03-01')
    submit()
    await screen.findByRole('alert')
    fill('Effective Date From', '2020-01-01')
    expect(
      screen.getByLabelText('Settlement Date To').getAttribute('aria-invalid')
    ).toBe('true')
  })

  it('uses the server page count when its page size differs from the requested size', async () => {
    searchInvestorData.mockResolvedValue({
      data: {
        content: [transfer('abc')],
        totalElements: 45,
        totalPages: 3,
        size: 15,
      },
    })
    renderPage()
    await screen.findByText('abc')
    expect(screen.getByRole('combobox').textContent).toContain('15')
    expect(
      (screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  })

  it('announces that it is loading, then that nothing matched', async () => {
    let resolve: (value: unknown) => void = () => {}
    searchInvestorData.mockReturnValue(
      new Promise(done => {
        resolve = done
      })
    )
    renderPage()

    expect((await screen.findByRole('status')).textContent).toBe('Loading...')

    await act(async () => {
      resolve(page([]))
    })

    expect(screen.getByRole('status').textContent).toBe('No data found')
  })

  it('keeps rows without any id apart when opening amounts', async () => {
    const noIds = { transferId: undefined, transferExternalId: undefined }
    searchInvestorData.mockResolvedValue(
      page([
        transfer('', { ...noIds, details: withDetails, loan: { loanId: 1 } }),
        transfer('', { ...noIds, details: withDetails, loan: { loanId: 2 } }),
      ])
    )
    renderPage()
    const toggles = () => screen.getAllByRole('button', { name: /Details for/ })
    await screen.findAllByRole('button', { name: /Details for/ })

    fireEvent.click(toggles()[0])

    expect(toggles()[0].getAttribute('aria-expanded')).toBe('true')
    expect(toggles()[1].getAttribute('aria-expanded')).toBe('false')
  })

  it('marks the effective range, and only that one, when it is inverted', async () => {
    searchInvestorData.mockResolvedValue(page([transfer('abc')]))
    renderPage()
    await screen.findByText('abc')

    fill('Effective Date From', '2020-03-31')
    fill('Effective Date To', '2020-03-01')
    submit()

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toMatch(/Effective Date To must be on or after/)
    expect(alert.textContent).not.toMatch(/Settlement Date To/)
    for (const label of ['Effective Date From', 'Effective Date To']) {
      expect(screen.getByLabelText(label).getAttribute('aria-invalid')).toBe(
        'true'
      )
    }
    for (const label of ['Settlement Date From', 'Settlement Date To']) {
      expect(
        screen.getByLabelText(label).getAttribute('aria-invalid')
      ).toBeNull()
    }
    expect(searchInvestorData).toHaveBeenCalledTimes(1)
  })

  it('reports both ranges at once when both are inverted', async () => {
    searchInvestorData.mockResolvedValue(page([transfer('abc')]))
    renderPage()
    await screen.findByText('abc')

    fill('Effective Date From', '2020-03-31')
    fill('Effective Date To', '2020-03-01')
    fill('Settlement Date From', '2020-03-31')
    fill('Settlement Date To', '2020-03-01')
    submit()

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toMatch(/Effective Date To must be on or after/)
    expect(alert.textContent).toMatch(/Settlement Date To must be on or after/)
    for (const label of [
      'Effective Date From',
      'Effective Date To',
      'Settlement Date From',
      'Settlement Date To',
    ]) {
      expect(screen.getByLabelText(label).getAttribute('aria-invalid')).toBe(
        'true'
      )
    }
  })

  it('keeps the paging controls usable while the next page loads', async () => {
    let resolve: (value: unknown) => void = () => {}
    searchInvestorData
      .mockResolvedValueOnce(page([transfer('abc')], 120))
      .mockReturnValueOnce(
        new Promise(done => {
          resolve = done
        })
      )
    renderPage()
    await screen.findByText('abc')

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect((await screen.findByRole('status')).textContent).toBe('Loading...')
    expect(
      screen.getByRole('button', { name: 'Previous' }).hasAttribute('disabled')
    ).toBe(false)
    expect(
      screen.getByRole('button', { name: 'Next' }).hasAttribute('disabled')
    ).toBe(false)

    await act(async () => {
      resolve(page([transfer('next')], 120))
    })
    expect(await screen.findByText('next')).toBeTruthy()
  })

  it('retries the same page and filters after a failure', async () => {
    searchInvestorData
      .mockResolvedValueOnce(page([transfer('abc')], 120))
      .mockResolvedValueOnce(page([transfer('abc')], 120))
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(page([transfer('later')], 120))
    renderPage()
    await screen.findByText('abc')

    fill('Transfer, owner or loan external ID', 'abc')
    submit()
    await waitFor(() => expect(searchInvestorData).toHaveBeenCalledTimes(2))
    await screen.findByText('abc')

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByRole('alert')
    const failed = lastRequest()
    expect(failed).toEqual({ page: 1, size: 50, request: { text: 'abc' } })

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('later')).toBeTruthy()
    expect(searchInvestorData).toHaveBeenCalledTimes(4)
    expect(lastRequest()).toEqual(failed)
  })

  it('keeps the button label while loading and only disables it', async () => {
    let resolve: (value: unknown) => void = () => {}
    searchInvestorData.mockReturnValue(
      new Promise(done => {
        resolve = done
      })
    )
    renderPage()

    const button = await screen.findByRole('button', { name: 'Search' })
    expect(button.hasAttribute('disabled')).toBe(true)

    await act(async () => {
      resolve(page([]))
    })
    expect(
      screen.getByRole('button', { name: 'Search' }).hasAttribute('disabled')
    ).toBe(false)
  })

  it('caps every date at the last year Fineract reads', async () => {
    searchInvestorData.mockResolvedValue(page([transfer('abc')]))
    renderPage()
    await screen.findByText('abc')

    for (const label of [
      'Effective Date From',
      'Effective Date To',
      'Settlement Date From',
      'Settlement Date To',
    ]) {
      expect(screen.getByLabelText(label).getAttribute('max')).toBe(
        '9999-12-31'
      )
    }
  })

  it('does not search for a year past 9999, which Fineract answers with 400', async () => {
    searchInvestorData.mockResolvedValue(page([transfer('abc')]))
    renderPage()
    await screen.findByText('abc')

    fill('Settlement Date From', '10000-01-01')
    submit()

    expect(searchInvestorData).toHaveBeenCalledTimes(1)
  })

  it('still searches up to 9999-12-31, the end of an open-ended transfer', async () => {
    searchInvestorData.mockResolvedValue(page([transfer('abc')]))
    renderPage()
    await screen.findByText('abc')

    fill('Effective Date To', '9999-12-31')
    submit()

    await waitFor(() => expect(searchInvestorData).toHaveBeenCalledTimes(2))
    expect(lastRequest().request).toEqual({ effectiveToDate: '9999-12-31' })
  })

  it('says so when nothing matches', async () => {
    searchInvestorData.mockResolvedValue(page([]))
    renderPage()

    expect(await screen.findByText('No data found')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows a failure instead of "No data found" and retries', async () => {
    searchInvestorData.mockRejectedValueOnce(new Error('timeout'))
    searchInvestorData.mockResolvedValueOnce(page([transfer('abc')]))
    renderPage()

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toMatch(/Failed to load investor transfers/)
    expect(screen.queryByText('No data found')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('abc')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(searchInvestorData).toHaveBeenCalledTimes(2)
  })

  it('ignores a slow response that arrives after a newer request', async () => {
    let resolveSlow: (value: unknown) => void = () => {}
    searchInvestorData
      .mockResolvedValueOnce(page([transfer('first')], 500))
      .mockReturnValueOnce(new Promise(resolve => (resolveSlow = resolve)))
      .mockResolvedValueOnce(page([transfer('fresh')], 500))
    renderPage()
    await screen.findByText('first')

    // Page 2 is slow. The page size changes before it arrives.
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(searchInvestorData).toHaveBeenCalledTimes(2))
    const pendingSignal = searchInvestorData.mock.calls[1][1].signal
    openPageSizeMenu()
    fireEvent.click(await screen.findByRole('option', { name: '100' }))
    await screen.findByText('fresh')
    expect(pendingSignal.aborted).toBe(true)

    await act(async () => {
      resolveSlow(page([transfer('stale')], 500))
    })

    expect(screen.queryByText('stale')).toBeNull()
    expect(screen.getByText('fresh')).toBeTruthy()
  })

  it('offers no paging for the old result while a new search loads', async () => {
    searchInvestorData.mockResolvedValueOnce(
      page(
        Array.from({ length: 50 }, (_, i) =>
          transfer(`t${i}`, { transferId: i })
        ),
        120
      )
    )
    renderPage()
    await screen.findByText('t0')

    let answer: (value: unknown) => void = () => {}
    searchInvestorData.mockImplementationOnce(
      () => new Promise(resolve => (answer = resolve))
    )
    fill('Transfer, owner or loan external ID', 'only-one')
    submit()

    // 120 results belonged to the old search, so Next would page past the new one
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()

    await act(async () => answer(page([transfer('only-one')], 1)))
    expect(await screen.findByText('only-one')).toBeTruthy()
    expect(screen.getByText('1 transfer • Page 1 of 1')).toBeTruthy()
  })

  it('clears state immediately on session replacement and discards late success and failure', async () => {
    const first = page([transfer('old-row', { details: withDetails })], 120)
    let resolveLate: (value: unknown) => void = () => {}
    let rejectLate: (reason: unknown) => void = () => {}
    searchInvestorData
      .mockResolvedValueOnce(first)
      .mockImplementationOnce(
        () => new Promise(resolve => (resolveLate = resolve))
      )
      .mockResolvedValueOnce(page([transfer('new-row')], 1))

    renderPage()
    await screen.findByText('old-row')
    fireEvent.click(screen.getByRole('button', { name: 'Details for old-row' }))
    await screen.findByText('Principal Outstanding')

    // Start a slow request under session 1
    fill('Transfer, owner or loan external ID', 'old-filter')
    submit()
    await waitFor(() => expect(searchInvestorData).toHaveBeenCalledTimes(2))

    // Replace the session (e.g. from another tab)
    await act(async () => {
      commitPasswordSession({
        authKey: btoa('bob:synthetic-pass'),
        target: { server: 'https://other.example.org', tenant: 'tenant2' },
        user: { userId: 2, username: 'bob' },
      })
    })

    expect(await screen.findByText('new-row')).toBeTruthy()
    expect(screen.queryByText('old-row')).toBeNull()
    expect(screen.queryByText('Principal Outstanding')).toBeNull()
    expect(
      (
        screen.getByLabelText(
          'Transfer, owner or loan external ID'
        ) as HTMLInputElement
      ).value
    ).toBe('')
    expect(lastRequest()).toEqual({ page: 0, size: 50, request: {} })

    // Late success from session 1 is discarded
    await act(async () => {
      resolveLate(page([transfer('stale-from-s1')], 1))
    })
    expect(screen.queryByText('stale-from-s1')).toBeNull()
    expect(screen.getByText('new-row')).toBeTruthy()

    // Trigger a slow request on session 2, then replace session and reject late
    searchInvestorData
      .mockImplementationOnce(
        () => new Promise((_, reject) => (rejectLate = reject))
      )
      .mockResolvedValueOnce(page([transfer('third-row')], 1))

    fill('Transfer, owner or loan external ID', 's2-filter')
    submit()
    await waitFor(() => expect(searchInvestorData).toHaveBeenCalledTimes(4))

    await act(async () => {
      commitPasswordSession({
        authKey: btoa('alice:synthetic-pass'),
        target: { server: 'https://localhost:8443', tenant: 'default' },
        user: { userId: 1, username: 'alice' },
      })
    })
    expect(await screen.findByText('third-row')).toBeTruthy()

    await act(async () => {
      rejectLate(new Error('late s2 failure'))
    })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('third-row')).toBeTruthy()
  })

  it('resets state when signing out and signing back into the same account', async () => {
    searchInvestorData.mockResolvedValueOnce(page([transfer('before-logout')]))
    renderPage()
    await screen.findByText('before-logout')

    fill('Transfer, owner or loan external ID', 'private-filter')
    await act(async () => {
      clearAuthSession()
    })
    expect(screen.queryByText('before-logout')).toBeNull()
    expect(
      screen.queryByLabelText('Transfer, owner or loan external ID')
    ).toBeNull()

    searchInvestorData.mockResolvedValueOnce(page([transfer('after-login')]))
    await act(async () => {
      commitPasswordSession({
        authKey: btoa('alice:synthetic-pass'),
        target: { server: 'https://localhost:8443', tenant: 'default' },
        user: { userId: 1, username: 'alice' },
      })
    })

    expect(await screen.findByText('after-login')).toBeTruthy()
    expect(screen.queryByText('before-logout')).toBeNull()
    expect(
      (
        screen.getByLabelText(
          'Transfer, owner or loan external ID'
        ) as HTMLInputElement
      ).value
    ).toBe('')
  })

  it('keeps state across a same-session credential refresh', async () => {
    searchInvestorData.mockResolvedValueOnce(page([transfer('kept-row')]))
    renderPage()
    await screen.findByText('kept-row')

    fill('Transfer, owner or loan external ID', 'my-filter')
    await act(async () => {
      setBasicToken(btoa('alice:rotated-pass'))
    })

    expect(screen.getByText('kept-row')).toBeTruthy()
    expect(
      (
        screen.getByLabelText(
          'Transfer, owner or loan external ID'
        ) as HTMLInputElement
      ).value
    ).toBe('my-filter')
    expect(searchInvestorData).toHaveBeenCalledTimes(1)
  })

  it('suspends requests when no authenticated session exists', () => {
    clearAuthSession()
    renderPage()

    expect(searchInvestorData).not.toHaveBeenCalled()
    expect(screen.queryByText('No data found')).toBeNull()
  })

  it('aborts the in-flight request when the search changes', async () => {
    let capturedSignal: AbortSignal | undefined
    searchInvestorData.mockImplementation(
      (_params: unknown, options?: { signal?: AbortSignal }) => {
        capturedSignal = options?.signal
        return new Promise(() => {})
      }
    )

    renderPage()
    await waitFor(() => expect(searchInvestorData).toHaveBeenCalledTimes(1))
    expect(capturedSignal?.aborted).toBe(false)

    await act(async () => {
      clearAuthSession()
    })
    expect(capturedSignal?.aborted).toBe(true)
  })

  it('clears previously displayed results when a request fails with an auth error', async () => {
    searchInvestorData
      .mockResolvedValueOnce(page([transfer('sensitive-row')], 100))
      .mockRejectedValueOnce(new Error('Request failed with status code 401'))

    renderPage()
    await screen.findByText('sensitive-row')

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByText('sensitive-row')).toBeNull()
  })

  it('keeps row expansion unique when a row external ID matches the index fallback shape', async () => {
    const firstRow = {
      transferExternalId: 'row-1',
      status: 'ACTIVE',
      details: { totalPrincipalOutstanding: 111, totalOutstanding: 333 },
    }
    const secondRow = {
      status: 'PENDING',
      details: { totalPrincipalOutstanding: 222, totalOutstanding: 444 },
    }
    searchInvestorData.mockResolvedValueOnce(page([firstRow, secondRow], 2))

    renderPage()
    await screen.findByText('ACTIVE')
    fireEvent.click(screen.getByRole('button', { name: 'Details for row-1' }))

    expect(await screen.findByText('111.00', { selector: 'dd' })).toBeTruthy()
    expect(screen.queryByText('222.00', { selector: 'dd' })).toBeNull()
  })

  it('hides stale pagination counts while loading a new page size', async () => {
    let resolveSized!: (value: unknown) => void
    searchInvestorData
      .mockResolvedValueOnce(page([transfer('first-page')], 120))
      .mockImplementationOnce(
        () => new Promise(resolve => (resolveSized = resolve))
      )

    renderPage()
    await screen.findByText('first-page')
    expect(screen.getByRole('button', { name: 'Next' })).toBeTruthy()

    openPageSizeMenu()
    fireEvent.click(await screen.findByRole('option', { name: '200' }))

    await waitFor(() =>
      expect(lastRequest()).toMatchObject({ page: 0, size: 200 })
    )
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()

    await act(async () => {
      resolveSized(page([transfer('sized-page')], 120))
    })
    expect(await screen.findByText('sized-page')).toBeTruthy()
  })
})
