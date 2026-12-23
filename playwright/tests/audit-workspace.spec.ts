/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Page, test } from '@playwright/test'
import {
  mockFineract,
  seedMockedSession,
  type MockedFineract,
} from '../fixtures/mocked-session'
import { AuditTrailEntryPage } from '../pages/system/audit-trail-entry.page'
import { AuditTrailsPage } from '../pages/system/audit-trails.page'

/**
 * React version of `audit-workspace.spec.ts` in openMF/web-app. The
 * Angular app has an audit workspace; this app has the filter form, the
 * table and the pager at System > Audit Trails, and a page for one
 * entry. The mocked answers are the ones of the web-app spec. Every
 * Fineract call is mocked.
 *
 * Reduced tests (web-app title, then what is not here):
 * - "grouping, keyboard selection, safe details, history, copy and
 *   complete export" is "keyboard selection and entry details". An
 *   entry opens on a page of its own, not in a card. No day groups, no
 *   resource history, no copy of a trail and no CSV export.
 * - "exact search modes, validated filters, dates and named presets" is
 *   "entity filter and validated date range". No search by trail id and
 *   no saved filters here. The dates have no time of day.
 * - "server pagination and sorting" is "server pagination". The table
 *   has no column sorting. A page has 10 rows, not 25.
 * - "backend refusal clears results and exposes retry" is "backend
 *   refusal clears results". There is no Retry button.
 * - "localized audit controls, server-filtered resource and user search"
 *   is "server-filtered resource and user search". The filters are
 *   fields of the form, not search modes.
 * - "responsive 390/768/1280/1920, light and dark" (4 tests) are
 *   "responsive 390/768/1280/1920". They open the page of the entry in
 *   place of the detail card. No Copy trail button; the dark part only
 *   took screenshots.
 *
 * Added here:
 * - "opens an entry with a click and shows its checker": the web-app
 *   tests open an entry with a click on the way to other checks.
 *
 * Left out:
 * - "permission restrictions and backend failure": not part of this
 *   port.
 * - "French catalog includes audit-specific controls": the texts of the
 *   page are not translated.
 * - "rapid selection cancels stale details and standalone route
 *   redacts": not part of this port.
 */

const PAGE_SIZE = 10

const event = (id = 12, extra: Record<string, unknown> = {}) => ({
  id,
  resourceId: 3,
  entityName: 'OFFICE',
  actionName: 'UPDATE',
  maker: 'fixture-user',
  madeOnDate: [2026, 11, 12, 12, 59, 45],
  processingResult: 'Processed',
  ...extra,
})

const searchTemplate = {
  appUsers: [{ id: 5, username: 'fixture-user' }],
  actionNames: ['UPDATE', 'CREATE', 'DELETE'],
  entityNames: ['OFFICE', 'CLIENT'],
  statuses: [
    { id: 1, processingResult: 'Processed' },
    { id: 2, processingResult: 'Pending' },
  ],
}

/**
 * Fineract's answer when it refuses a read. A 403 with an empty body, as
 * in the web-app spec, is read by this app as a lost two-factor token
 * and opens the verification page.
 */
const forbidden = {
  httpStatusCode: '403',
  defaultUserMessage: 'Insufficient privileges to perform this action.',
  userMessageGlobalisationCode: 'error.msg.not.authorized',
  errors: [],
}

/** The two entries of the short list. Entry 11 went through a checker. */
const entries = [
  event(12),
  event(11, {
    actionName: 'CREATE',
    madeOnDate: [2026, 11, 11, 15, 30],
    checker: 'fixture-checker',
    checkedOnDate: [2026, 11, 11, 16, 0],
  }),
]

/**
 * The command of an entry, as GET /audits/{id} sends it. The name holds
 * markup, and the amount has more digits than a JavaScript number keeps.
 */
const commandAsJson =
  '{"name":"<b>Submitted office</b>","externalId":"00003","amount":9007199254740993.0001}'

const ENTRY = /^\/audits\/(\d+)$/

interface MockOptions {
  /** Refuse the reads of the list. A test can set it after the page opened. */
  denied?: boolean
  /** 27 entries, served by offset and limit. */
  many?: boolean
}

async function mock(
  page: Page,
  options: MockOptions = {}
): Promise<MockedFineract> {
  await seedMockedSession(page, { username: 'fixture-user' })
  return mockFineract(page, [
    { path: '/audits/searchtemplate', answer: { json: searchTemplate } },
    {
      path: ENTRY,
      answer: request => {
        const id = Number(new URL(request.url()).pathname.split('/').pop())
        const entry = entries.find(item => item.id === id) ?? event(id)
        return { json: { ...entry, commandAsJson } }
      },
    },
    {
      path: '/audits',
      answer: request => {
        if (options.denied) return { status: 403, json: forbidden }
        if (!options.many) {
          return {
            json: { totalFilteredRecords: entries.length, pageItems: entries },
          }
        }
        const query = new URL(request.url()).searchParams
        const offset = Number(query.get('offset'))
        const limit = Number(query.get('limit'))
        const pageItems = Array.from(
          { length: Math.max(0, Math.min(limit, 27 - offset)) },
          (_, index) => event(100 - offset - index)
        )
        return { json: { totalFilteredRecords: 27, pageItems } }
      },
    },
  ])
}

const auditReads = (api: MockedFineract) => api.calls('GET', '/audits')

/** The query of the last read of the audit entries. */
const lastQuery = (api: MockedFineract): URLSearchParams =>
  new URL(auditReads(api).at(-1)!.url()).searchParams

test('keyboard selection and entry details', async ({ page }) => {
  const api = await mock(page)
  const audit = new AuditTrailsPage(page)
  await audit.navigate()
  await expect(audit.entryRows).toHaveCount(2)
  // The list does not read the entries one by one.
  expect(api.calls('GET', ENTRY)).toHaveLength(0)

  await audit.openEntryWithKeyboard(12)
  const entry = new AuditTrailEntryPage(page, 12)
  await entry.waitForLoad()
  // No checker took part, so the entry has no checker fields.
  await expect(entry.fieldLabels).toHaveText(
    entry.labelsOf([
      'id',
      'action',
      'entity',
      'resourceId',
      'status',
      'madeBy',
      'madeOn',
    ])
  )
  await expect(entry.field('id')).toHaveText('12')
  await expect(entry.field('action')).toHaveText('UPDATE')
  await expect(entry.field('entity')).toHaveText('OFFICE')
  await expect(entry.field('resourceId')).toHaveText('3')
  await expect(entry.field('status')).toHaveText('Processed')
  await expect(entry.field('madeBy')).toHaveText('fixture-user')
  await expect(entry.field('madeOn')).toHaveText(/^Nov 12, 2026, 12:59:45\sPM$/)

  // The markup in the name is shown as text and draws nothing.
  await expect(entry.command).toContainText('<b>Submitted office</b>')
  await expect(entry.commandBoldMarkup).toHaveCount(0)
  // The stored text keeps every digit of the amount.
  await entry.showCommandAsStoredText()
  await expect(entry.command).toContainText('9007199254740993.0001')

  await entry.back()
  await audit.waitForLoad()
  await expect(audit.entryRows).toHaveCount(2)
  expect(api.requests.every(request => request.method() === 'GET')).toBe(true)
  expect(api.unmatched).toEqual([])
})

test('opens an entry with a click and shows its checker', async ({ page }) => {
  const api = await mock(page)
  const audit = new AuditTrailsPage(page)
  await audit.navigate()
  await expect(audit.entryRows).toHaveCount(2)

  await audit.openEntry(11)
  const entry = new AuditTrailEntryPage(page, 11)
  await entry.waitForLoad()
  await expect(entry.field('id')).toHaveText('11')
  await expect(entry.field('action')).toHaveText('CREATE')
  await expect(entry.field('madeOn')).toHaveText(/^Nov 11, 2026, 03:30:00\sPM$/)
  await expect(entry.field('checker')).toHaveText('fixture-checker')
  await expect(entry.field('checkedOn')).toHaveText(
    /^Nov 11, 2026, 04:00:00\sPM$/
  )
  await expect(entry.command).toContainText('Submitted office')
  expect(api.calls('GET', ENTRY).length).toBeGreaterThan(0)
  expect(api.unmatched).toEqual([])
})

test('entity filter and validated date range', async ({ page }) => {
  const api = await mock(page)
  const audit = new AuditTrailsPage(page)
  await audit.navigate()
  await expect(audit.entryRows).toHaveCount(2)

  await audit.selectEntity('OFFICE')
  await audit.search()
  await expect.poll(() => lastQuery(api).get('entityName')).toBe('OFFICE')

  await audit.fillDateRange('2026-11-12', '2026-11-11')
  const reads = auditReads(api).length
  await audit.search()
  await expect(audit.dateRangeError).toBeVisible()
  expect(auditReads(api)).toHaveLength(reads)

  await audit.toDateInput.fill('2026-11-13')
  await audit.search()
  await expect(audit.dateRangeError).toBeHidden()
  await expect
    .poll(() => lastQuery(api).get('makerDateTimeFrom'))
    .toBe('2026-11-12')
  expect(lastQuery(api).get('makerDateTimeTo')).toBe('2026-11-13')
  expect(lastQuery(api).get('dateFormat')).toBe('yyyy-MM-dd')
  expect(lastQuery(api).get('entityName')).toBe('OFFICE')
  expect(api.unmatched).toEqual([])
})

test('server pagination', async ({ page }) => {
  const api = await mock(page, { many: true })
  const audit = new AuditTrailsPage(page)
  await audit.navigate()
  await expect(audit.entryRows).toHaveCount(PAGE_SIZE)
  await expect(audit.pager).toHaveText('27 entries \u2022 Page 1 of 3')
  expect(lastQuery(api).get('offset')).toBe('0')
  expect(lastQuery(api).get('limit')).toBe(String(PAGE_SIZE))

  await audit.gotoNextPage()
  await expect(audit.pager).toHaveText('27 entries \u2022 Page 2 of 3')
  await expect(audit.entryRows).toHaveCount(PAGE_SIZE)
  await expect(audit.entryRows.first()).toContainText('90')
  expect(lastQuery(api).get('offset')).toBe(String(PAGE_SIZE))

  await audit.gotoNextPage()
  await expect(audit.pager).toHaveText('27 entries \u2022 Page 3 of 3')
  await expect(audit.entryRows).toHaveCount(7)
  expect(lastQuery(api).get('offset')).toBe(String(2 * PAGE_SIZE))
  await expect(audit.nextPageButton).toBeDisabled()
  expect(api.unmatched).toEqual([])
})

test('backend refusal clears results', async ({ page }) => {
  const options: MockOptions = {}
  const api = await mock(page, options)
  const audit = new AuditTrailsPage(page)
  await audit.navigate()
  await expect(audit.entryRows).toHaveCount(2)
  await expect(audit.loadError).toBeHidden()

  // The next read is refused: the entries on screen are no longer known.
  // Search reads again only when a filter changed.
  options.denied = true
  const reads = auditReads(api).length
  await audit.selectEntity('OFFICE')
  await audit.search()
  await expect(audit.loadError).toBeVisible()
  await expect(audit.entryRows).toHaveCount(0)
  expect(auditReads(api).length).toBeGreaterThan(reads)
  expect(api.unmatched).toEqual([])
})

test('server-filtered resource and user search', async ({ page }) => {
  const api = await mock(page)
  const audit = new AuditTrailsPage(page)
  await audit.navigate()
  await expect(audit.entryRows).toHaveCount(2)

  await audit.resourceIdInput.fill('3')
  await audit.search()
  await expect.poll(() => lastQuery(api).get('resourceId')).toBe('3')

  await audit.selectUser('fixture-user')
  await audit.search()
  await expect.poll(() => lastQuery(api).get('makerId')).toBe('5')
  expect(api.unmatched).toEqual([])
})

for (const width of [390, 768, 1280, 1920]) {
  test(`responsive ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1200 })
    const api = await mock(page)
    const audit = new AuditTrailsPage(page)
    await audit.navigate()
    await expect(audit.entryRows).toHaveCount(2)

    await audit.openEntry(12)
    const entry = new AuditTrailEntryPage(page, 12)
    await entry.waitForLoad()
    await expect(entry.command).toContainText('Submitted office')
    expect(api.unmatched).toEqual([])
    expect(await entry.hasHorizontalOverflow()).toBe(false)
  })
}
