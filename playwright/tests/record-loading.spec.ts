/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Page, test } from '@playwright/test'
import { readFile } from 'fs/promises'
import {
  mockFineract,
  seedMockedSession,
  type MockAnswer,
  type MockedFineract,
} from '../fixtures/mocked-session'
import { ClientsListPage } from '../pages/clients-list.page'
import { LoansListPage } from '../pages/loans/loans-list.page'

/**
 * React version of `record-loading.spec.ts` in openMF/web-app. Both
 * lists exist here but load in another way, so the checks on requests
 * are written for the calls this app makes. The loan and client records
 * are the ones of the web-app spec. Every Fineract call is mocked.
 *
 * - Loans: the Angular app asks POST /v2/loans/search for one page of 50
 *   at a time. This app reads every loan with GET /loans, 100 first and
 *   then 500 at a time, and searches, filters, sorts and pages in the
 *   browser, 10 rows a page.
 * - Clients: the Angular app asks POST /v2/clients/search with a list of
 *   statuses. This app asks GET /clients with one status, 25 a page.
 *
 * Reduced tests (web-app title, then what differs):
 * - "loads a complete bounded first page even when later pages are
 *   delayed": the later requests are the next chunks, which start by
 *   themselves, not the next page.
 * - "uses native offsets and totals for the unfiltered all-status
 *   listing" is "pages the unfiltered all-status listing with its
 *   total". The same rows and totals, but paging asks the server
 *   nothing. No "Last page" button.
 * - "applies the latest search and preserves exact office and product
 *   matching" is "searches the loaded loans and preserves exact office
 *   and product matching". A search sends no request, so there is no
 *   late answer to discard.
 * - "keeps customer pagination and uses the exact pending bucket with
 *   one bounded request" is "keeps customer pagination and uses the
 *   pending status with one bounded request". The request names the
 *   status `pending`; which statuses that covers is up to Fineract.
 * - "distinguishes initial and additional failures and can retry": a
 *   failed first read has no Retry button, the page is loaded again.
 * - "requests selected datatable columns with the current page and
 *   retries a failed projection" is "requests the rows of a selected
 *   datatable column and retries a failed read". The rows come from
 *   POST /datatables/{table}/query, not with the page of loans.
 * - "exports all matching loans, preserves global sort and refuses a
 *   partial workbook" ends in "... a partial file". The export is a CSV
 *   file made from the loaded loans; with a chunk missing the button is
 *   disabled instead of showing a message.
 * - "shows localized page-loading feedback in the dark theme on mobile":
 *   Spanish is es-ES here, and the text is the common "Cargando...".
 *
 * Left out:
 * - "does not label stale rows as the pending or failed native page": a
 *   page is never requested, so it is never pending or failed.
 * - "waits for a search before it loads loans and clients when
 *   preloading is off": no preloadLoans and preloadClients settings.
 * - "starts the loan and client search only after 3 characters": no
 *   minimum length, the lists search from the first character.
 * - "requests a global custom sort and retains only the returned page":
 *   the sort is done in the browser and keeps empty cells last in both
 *   directions, so there is no sort request and another row order.
 * - "exports current server results with custom cells even after a
 *   same-count portfolio change": the export reads nothing from the
 *   server.
 * - "WEB-1556 localizes loan status pills and tooltips while filtering
 *   on Fineract statuses": the status is shown as Fineract sends it, in
 *   every language.
 * - "WEB-1556 exports the localized loan statuses": same, and no XLSX.
 */

const FIRST_CHUNK = 100
const NEXT_CHUNK = 500
const LOANS_PAGE_SIZE = 10
const CLIENTS_PAGE_SIZE = 25
const TOTAL_CLIENTS = 42694

const DATATABLE = 'Loan Flags'
const DATATABLE_COLUMN = `dt:${DATATABLE}:note`
/** The table name is in the path, so the space arrives encoded. */
const DATATABLE_QUERY = /^\/datatables\/Loan(%20| )Flags\/query$/

function loanFixture(id: number) {
  const closed = id % 5 === 0
  const group = id === 4
  return {
    id,
    accountNo: String(id).padStart(8, '0'),
    clientId: group ? undefined : id,
    clientName: group ? undefined : `Synthetic Borrower ${id}`,
    clientOfficeId: group ? undefined : (id % 2) + 1,
    group: group ? { id: 99, name: 'Synthetic Group', officeId: 1 } : undefined,
    loanProductId: (id % 2) + 1,
    loanProductName: `Synthetic Product ${(id % 2) + 1}`,
    principal: 1280.75,
    currency: { code: 'USD' },
    status: closed
      ? { id: 600, value: 'Closed', closed: true }
      : { id: 300, value: 'Active', active: true },
  }
}

const isPendingClient = (id: number) => id % 3 === 1

function clientFixture(id: number) {
  return {
    id,
    accountNo: String(id),
    displayName: `Synthetic Client ${id}`,
    officeName: 'Synthetic Office',
    status: isPendingClient(id)
      ? {
          code: 'clientStatusType.transfer.in.progress',
          value: 'Transfer in progress',
        }
      : { code: 'clientStatusType.active', value: 'Active' },
  }
}

type Early = MockAnswer | undefined | void

interface Prepared {
  api: MockedFineract
  /**
   * Called before a request is answered. An answer returned here is
   * sent instead of the records.
   */
  handlers: {
    beforeLoans: (offset: number, limit: number) => Promise<Early>
    beforeDatatableRows: () => Promise<Early>
  }
}

async function prepare(
  page: Page,
  totalLoans = 120,
  preferences: { language?: string; theme?: string } = {}
): Promise<Prepared> {
  await seedMockedSession(page, { username: 'synthetic' })
  // After the session: its script sets the language to en-US.
  await page.addInitScript(({ language, theme }) => {
    if (language) localStorage.setItem('mifosLanguage', language)
    if (theme) localStorage.setItem('theme', theme)
  }, preferences)

  const handlers: Prepared['handlers'] = {
    beforeLoans: async () => undefined,
    beforeDatatableRows: async () => undefined,
  }
  const api = await mockFineract(page, [
    {
      path: '/loans',
      answer: async request => {
        const query = new URL(request.url()).searchParams
        const offset = Number(query.get('offset'))
        const limit = Number(query.get('limit'))
        const early = await handlers.beforeLoans(offset, limit)
        if (early) return early
        const pageItems = Array.from(
          { length: Math.max(0, Math.min(limit, totalLoans - offset)) },
          (_, index) => loanFixture(offset + index + 1)
        )
        return { json: { pageItems, totalFilteredRecords: totalLoans } }
      },
    },
    {
      path: '/clients',
      answer: request => {
        const query = new URL(request.url()).searchParams
        const status = query.get('status')
        const offset = Number(query.get('offset'))
        const limit = Number(query.get('limit'))
        const ids = Array.from(
          { length: TOTAL_CLIENTS },
          (_, index) => index + 1
        ).filter(
          id =>
            !status ||
            (status === 'pending' && isPendingClient(id)) ||
            (status === 'active' && !isPendingClient(id))
        )
        return {
          json: {
            pageItems: ids.slice(offset, offset + limit).map(clientFixture),
            totalFilteredRecords: ids.length,
          },
        }
      },
    },
    {
      path: '/offices',
      answer: {
        json: [
          { id: 1, name: 'Synthetic Office 1' },
          { id: 2, name: 'Synthetic Office 2' },
        ],
      },
    },
    {
      path: '/loanproducts',
      answer: {
        json: [
          { id: 1, name: 'Synthetic Product 1' },
          { id: 2, name: 'Synthetic Product 2' },
        ],
      },
    },
    {
      path: '/datatables',
      answer: {
        json: [
          {
            registeredTableName: DATATABLE,
            columnHeaderData: [
              { columnName: 'note', columnDisplayType: 'STRING' },
            ],
          },
        ],
      },
    },
    {
      method: 'POST',
      path: DATATABLE_QUERY,
      answer: async () =>
        (await handlers.beforeDatatableRows()) || {
          json: { content: [{ loan_id: 1, note: 'Original flag' }] },
        },
    },
  ])
  return { api, handlers }
}

const UNAVAILABLE: MockAnswer = { status: 503, json: {} }

const loanReads = (api: MockedFineract) => api.calls('GET', '/loans')

/**
 * The chunks of loans the page asked for, as [offset, limit], each one
 * once. The dev server runs the first read twice (React StrictMode),
 * a production build once.
 */
function chunks(api: MockedFineract): number[][] {
  const seen = new Set<string>()
  for (const request of loanReads(api)) {
    const query = new URL(request.url()).searchParams
    seen.add(`${query.get('offset')},${query.get('limit')}`)
  }
  return [...seen].map(pair => pair.split(',').map(Number))
}

/** A promise that stays pending until `release` is called. */
function gate(): { pending: Promise<void>; release: () => void } {
  let release = () => {}
  const pending = new Promise<void>(resolve => {
    release = resolve
  })
  return { pending, release }
}

test('loads a complete bounded first page even when later pages are delayed', async ({
  page,
}) => {
  const { api, handlers } = await prepare(page, 1200)
  const { pending, release } = gate()
  handlers.beforeLoans = async offset => {
    if (offset > 0) await pending
  }
  const loans = new LoansListPage(page)
  await loans.navigate()
  try {
    await expect(loans.loanRows).toHaveCount(LOANS_PAGE_SIZE)
    // 100 loans read, 20 of them closed and hidden.
    await expect(loans.count).toHaveText('80 loans')
    await expect(loans.loadingMore).toBeVisible()
    await expect
      .poll(() => chunks(api))
      .toEqual([
        [0, FIRST_CHUNK],
        [FIRST_CHUNK, NEXT_CHUNK],
      ])
    await expect(loans.borrowerLink('Synthetic Borrower 1')).toHaveAttribute(
      'href',
      /clients\/1\/general/
    )
    await expect(loans.borrowerLink('Synthetic Group')).toHaveAttribute(
      'href',
      /groups\/99\/general/
    )
  } finally {
    release()
  }
  await expect(loans.loadingMore).toBeHidden()
  await expect(loans.count).toHaveText('960 loans')
  expect(chunks(api)).toEqual([
    [0, FIRST_CHUNK],
    [FIRST_CHUNK, NEXT_CHUNK],
    [FIRST_CHUNK + NEXT_CHUNK, NEXT_CHUNK],
    [FIRST_CHUNK + 2 * NEXT_CHUNK, NEXT_CHUNK],
  ])
  expect(api.unmatched).toEqual([])
})

test('pages the unfiltered all-status listing with its total', async ({
  page,
}) => {
  const { api } = await prepare(page)
  const loans = new LoansListPage(page)
  await loans.navigate()
  await expect(loans.count).toHaveText('96 loans')
  const reads = loanReads(api).length

  await loans.showClosedAccounts()
  await expect(loans.count).toHaveText('120 loans')
  await loans.setItemsPerPage(50)
  await expect(loans.loanRows).toHaveCount(50)
  await expect(loans.loanRows.nth(4)).toContainText('Synthetic Borrower 5')
  await loans.gotoNextPage()
  await expect(loans.loanRows.first()).toContainText('Synthetic Borrower 51')
  await loans.gotoNextPage()
  await expect(loans.loanRows).toHaveCount(20)
  await expect(loans.loanRows.first()).toContainText('Synthetic Borrower 101')
  await expect(loans.pageInfo).toHaveText(
    'Showing 20 of 120 items \u2022 Page 3 of 3'
  )
  await expect(loans.nextPageButton).toBeDisabled()

  // Every loan was read when the page opened, so paging asked nothing.
  expect(loanReads(api)).toHaveLength(reads)
  expect(chunks(api)).toEqual([
    [0, FIRST_CHUNK],
    [FIRST_CHUNK, NEXT_CHUNK],
  ])
  expect(api.unmatched).toEqual([])
})

test('searches the loaded loans and preserves exact office and product matching', async ({
  page,
}) => {
  const { api } = await prepare(page, 1800)
  const loans = new LoansListPage(page)
  await loans.navigate()
  // The export is enabled once every chunk is in.
  await expect(loans.exportButton).toBeEnabled()
  await expect(loans.loanRows).toHaveCount(LOANS_PAGE_SIZE)
  const reads = loanReads(api).length

  await loans.search('Synthetic Borrower 1247')
  await expect(loans.loanRows).toHaveCount(1)
  await expect(loans.borrowerLink('Synthetic Borrower 1247')).toBeVisible()
  await loans.search('Synthetic Borrower 23')
  await expect(
    loans.loanRows.first().getByRole('link', {
      name: 'Synthetic Borrower 23',
      exact: true,
    })
  ).toBeVisible()
  await expect(
    loans.loanRows.filter({ hasText: 'Synthetic Borrower 1247' })
  ).toHaveCount(0)
  await loans.search('')
  await expect(loans.loanRows).toHaveCount(LOANS_PAGE_SIZE)

  await loans.selectOffice('Synthetic Office 1')
  await loans.selectProduct('Synthetic Product 2')
  await expect(loans.noResults).toBeVisible()
  await expect(loans.loanRows).toHaveCount(0)
  await loans.selectProduct('Synthetic Product 1')
  await expect(loans.loanRows.first()).toContainText('Synthetic Borrower 2')

  // The search and the filters run over the loaded loans.
  expect(loanReads(api)).toHaveLength(reads)
  expect(api.unmatched).toEqual([])
})

test('keeps customer pagination and uses the pending status with one bounded request', async ({
  page,
}) => {
  const { api } = await prepare(page)
  const clients = new ClientsListPage(page)
  await clients.navigate()
  await expect(clients.clientRows).toHaveCount(CLIENTS_PAGE_SIZE)

  // The four counts of the status buttons ask for one client each.
  const listReads = () =>
    api
      .calls('GET', '/clients')
      .map(request => new URL(request.url()).searchParams)
      .filter(query => query.get('limit') !== '1')
  expect(new Set(listReads().map(String))).toEqual(
    new Set([
      `offset=0&limit=${CLIENTS_PAGE_SIZE}&orderBy=displayName&sortOrder=ASC`,
    ])
  )
  const reads = listReads().length

  await clients.filterByPendingStatus()
  await expect(clients.count).toHaveText('14232 clients')
  await expect(clients.clientRows).toHaveCount(CLIENTS_PAGE_SIZE)
  await expect(clients.clientRows.nth(1)).toContainText('Synthetic Client 4')
  expect(listReads()).toHaveLength(reads + 1)
  const last = listReads().at(-1)!
  expect(last.get('status')).toBe('pending')
  expect(last.get('offset')).toBe('0')
  expect(last.get('limit')).toBe(String(CLIENTS_PAGE_SIZE))
  expect(api.unmatched).toEqual([])
})

test('distinguishes initial and additional failures and can retry', async ({
  page,
}) => {
  const { api, handlers } = await prepare(page)
  let failAt = 0
  handlers.beforeLoans = async offset =>
    offset === failAt ? UNAVAILABLE : undefined
  const loans = new LoansListPage(page)
  await loans.navigate()
  await expect(loans.loadError).toBeVisible()
  await expect(loans.noResults).toBeHidden()
  await expect(loans.loanRows).toHaveCount(0)

  failAt = FIRST_CHUNK
  await page.reload()
  await expect(loans.loanRows).toHaveCount(LOANS_PAGE_SIZE)
  await expect(loans.partialLoadNotice).toBeVisible()
  await expect(loans.retryButton).toBeVisible()
  await expect(loans.loadError).toBeHidden()
  await expect(loans.count).toHaveText('80 loans')
  await expect(loans.exportButton).toBeDisabled()

  failAt = -1
  await loans.retryButton.click()
  await expect(loans.partialLoadNotice).toBeHidden()
  await expect(loans.count).toHaveText('96 loans')
  await expect(loans.pageInfo).toHaveText(
    'Showing 10 of 96 items \u2022 Page 1 of 10'
  )
  await expect(loans.exportButton).toBeEnabled()
  // The retry reads the whole list again, 500 at a time.
  expect(chunks(api)).toContainEqual([0, NEXT_CHUNK])
  expect(api.unmatched).toEqual([])
})

test('requests the rows of a selected datatable column and retries a failed read', async ({
  page,
}) => {
  const { api, handlers } = await prepare(page)
  let blocked = true
  handlers.beforeDatatableRows = async () => (blocked ? UNAVAILABLE : undefined)
  const loans = new LoansListPage(page)
  await loans.presetColumns(['status', DATATABLE_COLUMN])
  await loans.navigate()
  await expect(loans.datatableColumnsFailedNotice).toBeVisible()
  await expect(loans.retryButton).toBeVisible()
  await expect(loans.loanRows).toHaveCount(LOANS_PAGE_SIZE)
  await expect(loans.exportButton).toBeDisabled()
  expect(
    api.calls('POST', DATATABLE_QUERY).at(-1)!.postDataJSON()
  ).toMatchObject({
    request: { resultColumns: ['loan_id', 'note'] },
    page: 0,
    size: 500,
  })

  blocked = false
  await loans.retryButton.click()
  await expect(loans.loanRows.first()).toContainText('Original flag')
  await expect(loans.datatableColumnsFailedNotice).toBeHidden()
  await expect(loans.loanRows).toHaveCount(LOANS_PAGE_SIZE)
  expect(api.unmatched).toEqual([])
})

test('exports all matching loans, preserves global sort and refuses a partial file', async ({
  page,
}) => {
  const { api, handlers } = await prepare(page, 650)
  let blocked = true
  handlers.beforeLoans = async offset =>
    blocked && offset === FIRST_CHUNK + NEXT_CHUNK ? UNAVAILABLE : undefined
  const loans = new LoansListPage(page)
  await loans.navigate()
  await expect(loans.loanRows).toHaveCount(LOANS_PAGE_SIZE)
  await expect(loans.partialLoadNotice).toBeVisible()
  await expect(loans.exportButton).toBeDisabled()

  blocked = false
  await loans.retryButton.click()
  await expect(loans.exportButton).toBeEnabled()
  await expect(loans.count).toHaveText('520 loans')
  await loans.sortByLoanAccount()
  await expect(loans.loanRows.first()).toContainText('Synthetic Borrower 1')
  await loans.sortByLoanAccount()
  await expect(loans.loanRows.first()).toContainText('Synthetic Borrower 649')

  const waiting = page.waitForEvent('download')
  await loans.exportButton.click()
  const download = await waiting
  expect(download.suggestedFilename()).toMatch(/^Loans_.+\.csv$/)
  const csv = (await readFile(await download.path(), 'utf8')).replace(
    /^\uFEFF/,
    ''
  )
  const lines = csv.split('\r\n')
  // The header and the 520 loans that are not closed.
  expect(lines).toHaveLength(521)
  expect(lines[0]).toBe('Borrower,Status,Loan Account,Principal,Loan Product')
  expect(lines[1]).toBe(
    'Synthetic Borrower 649,Active,00000649,"$1,280.75",Synthetic Product 2'
  )
  expect(lines[520]).toBe(
    'Synthetic Borrower 1,Active,00000001,"$1,280.75",Synthetic Product 2'
  )
  expect(api.unmatched).toEqual([])
})

test('shows localized page-loading feedback in the dark theme on mobile', async ({
  page,
}) => {
  const language = 'es-ES'
  await page.setViewportSize({ width: 390, height: 840 })
  const { api, handlers } = await prepare(page, 120, {
    language,
    theme: 'dark',
  })
  const { pending, release } = gate()
  handlers.beforeLoans = async offset => {
    if (offset === 0) await pending
  }
  const loans = new LoansListPage(page)
  await loans.navigate()
  try {
    await loans.expectDarkTheme()
    await loans.expectDocumentLanguage('es')
    await expect(loans.loanRows).toHaveCount(0)
    await expect(loans.loadingFeedback(language)).toBeVisible()
  } finally {
    release()
  }
  await expect(loans.loanRows).toHaveCount(LOANS_PAGE_SIZE)
  expect(api.unmatched).toEqual([])
})
