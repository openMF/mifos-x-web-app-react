/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, test } from '@playwright/test'

import {
  checkerInboxBackend,
  type CheckerInboxBackend,
} from '../fixtures/checker-inbox-data'
import {
  mockFineract,
  seedMockedSession,
  type MockedFineract,
} from '../fixtures/mocked-session'
import { CheckerInboxPage } from '../pages/tasks/checker-inbox.page'

/**
 * Checker Inbox tab, with every Fineract call answered by the spec.
 *
 * React version of `checker-inbox-workspace.spec.ts` in openMF/web-app.
 * The React inbox is the plain one: a filter form that applies on
 * Search, a table with checkboxes, and Approve, Reject and Delete for
 * the ticked entries with a confirmation and a result line. A test here
 * keeps the title of the web-app test when it still checks the same
 * thing, and a shorter one when a part of it has nothing to run on.
 *
 * Parts of the ported tests that are left out:
 * - the review panel: decisions are taken from the buttons above the
 *   table, and the confirmation names a count, not the request ids
 * - the pending count next to the title and in the side menu
 * - filters that apply without Search, and the customer search
 * - the Refresh button: Search reads the inbox again
 * - the date pop-up and its keyboard order: the dates are two date
 *   inputs, and they are sent as yyyy-MM-dd
 * - own requests left out of Select all: not part of this port
 * - "outcome unknown" for an entry that was accepted but is still
 *   pending: the result line counts approved and failed entries only
 * - colours, the side menu badge and the screenshots of the responsive
 *   tests
 *
 * `responsive inbox 390` is marked as failing for a defect of the app:
 * the page is wider than a 390px window. When the defect is fixed the
 * test passes, which Playwright reports, and the mark is then removed.
 *
 * Web-app tests that are left out:
 * - before screenshot: registered only with CHECKER_BASELINE, an
 *   evidence capture
 * - locks own individual decisions, redacts nested JSON and supports
 *   keyboard review: not part of this port
 * - legacy request links open the same safe inline review workflow: no
 *   /checker-inbox/:id/view route and no review panel
 * - cancels stale detail responses, preserves the newest selection and
 *   hides JSON by default: no review panel
 * - dark mode keeps blue decisions and readable surfaces: checks the
 *   colour of the review panel's Approve button
 * - shows individual and legal entity types from each client legal
 *   form, read once per client: no type of person column
 * - shows the submitted type of a pending client creation and unknown,
 *   denied and non-customer requests: no type of person column
 * - filters by type of person without a new query and resets alongside
 *   the technical entity filter: no type of person filter
 * - filters by keyboard and keeps the type readable in dark theme on a
 *   narrow screen: no type of person filter
 * - labels the type of person and keeps the technical entity filter
 *   distinct (Mexican Spanish): no type of person column
 * - can review and approve without general audit permissions: not part
 *   of this port
 * - shows the type as unavailable without client read access and still
 *   reviews the request: not part of this port
 * - gives the missing permission, not the own request, as the lock
 *   reason when same maker-checker is on: not part of this port
 * - enforces action permissions on both individual and bulk controls:
 *   not part of this port
 * - refuses a decision on a request another checker processed while the
 *   confirmation was open: the inbox is not read again before a write
 * - reads the inbox fresh with the HTTP cache enabled, so Refresh shows
 *   a newly submitted request: no HTTP cache setting and no Refresh
 * - keeps requests outside the checker permission out of every
 *   decision: not part of this port
 * - sees the pending list without any decision control: not part of
 *   this port
 */
let backend: CheckerInboxBackend
let fineract: MockedFineract

test.beforeEach(async ({ page }) => {
  backend = checkerInboxBackend()
  await seedMockedSession(page)
  fineract = await mockFineract(page, backend.routes)
})

// A call the backend above does not know, a write included, fails the test.
test.afterEach(() => {
  expect(fineract.unmatched).toEqual([])
})

async function open(inbox: CheckerInboxPage, count = 7): Promise<void> {
  await inbox.navigate()
  await expect(inbox.entryRows).toHaveCount(count)
}

for (const width of [390, 768, 1280, 1920]) {
  test(`responsive inbox ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1200 })
    const inbox = new CheckerInboxPage(page)
    await open(inbox)

    await inbox.entryCheckbox(2187).check()
    await expect(inbox.selectionSummary).toHaveText('1 of 7 entries selected')
    // The last entry of the table can be reached and ticked as well.
    await inbox.entryCheckbox(2181).check()
    await expect(inbox.selectionSummary).toHaveText('2 of 7 entries selected')
    expect(backend.writes).toHaveLength(0)
    // Marked here, so the 390px run fails on the next line and nowhere else.
    test.fail(
      width === 390,
      'MXWAR-490: The five tabs stay on one line, so at 390px the page is 506px wide and scrolls sideways.'
    )
    expect(await inbox.hasHorizontalOverflow()).toBe(false)
  })
}

test('filters by maker, action and resource ID and resets all controls', async ({
  page,
}) => {
  const inbox = new CheckerInboxPage(page)
  await open(inbox)

  await inbox.filterBy({ maker: 'juan' })
  await expect(inbox.entryRows).toHaveCount(3)
  expect(backend.reads.at(-1)!.searchParams.get('makerId')).toBe('1')

  await inbox.filterBy({ action: 'UPDATE' })
  await expect(inbox.entryRows).toHaveCount(1)

  await inbox.reset()
  await expect(inbox.entryRows).toHaveCount(7)
  await expect(inbox.makerDropdown).toHaveText('Any')
  await expect(inbox.actionDropdown).toHaveText('Any')

  await inbox.filterBy({ resourceId: '5' })
  await expect
    .poll(() => backend.reads.at(-1)?.searchParams.get('resourceId'))
    .toBe('5')
  await expect(inbox.entryRows).toHaveCount(0)
  await expect(inbox.content).toContainText(
    'No actions waiting for approval match these filters.'
  )

  await inbox.filterBy({ resourceId: '52' })
  await expect(inbox.entryRows).toHaveCount(1)
  await expect(inbox.entryCheckbox(2187)).toBeVisible()

  await inbox.reset()
  await expect(inbox.resourceIdInput).toHaveValue('')
  await expect(inbox.entryRows).toHaveCount(7)
  expect(backend.writes).toHaveLength(0)
})

test('validates date ranges and sends the date range and entity filter', async ({
  page,
}) => {
  const inbox = new CheckerInboxPage(page)
  await open(inbox)

  await inbox.filterBy({
    fromDate: '20 November 2026',
    toDate: '18 November 2026',
  })
  await expect(inbox.errorMessage).toHaveText(
    'From Date must be on or before To Date.'
  )
  expect(
    backend.reads.some(url => url.searchParams.has('makerDateTimeFrom'))
  ).toBe(false)

  await inbox.filterBy({ toDate: '24 November 2026' })
  await expect
    .poll(() => backend.reads.at(-1)!.searchParams.get('makerDateTimeFrom'))
    .toBe('2026-11-20')
  await expect
    .poll(() => backend.reads.at(-1)!.searchParams.get('makerDateTimeTo'))
    .toBe('2026-11-24')
  await expect(inbox.errorMessage).toBeHidden()

  await inbox.filterBy({ entity: 'LOAN' })
  await expect(inbox.entryRows).toHaveCount(2)
  expect(backend.reads.at(-1)!.searchParams.get('entityName')).toBe('LOAN')
})

test('confirms one approval, prevents duplicate writes and refreshes the list', async ({
  page,
}) => {
  const inbox = new CheckerInboxPage(page)
  await open(inbox)

  await inbox.entryCheckbox(2187).check()
  await inbox.decide('approve')
  await expect(inbox.confirmDialog).toContainText('Approve 1 entry?')
  expect(backend.writes).toHaveLength(0)

  let release!: () => void
  backend.hold = new Promise(resolve => (release = resolve))
  await inbox.confirm('approve')
  await expect.poll(() => backend.writes.length).toBe(1)
  // While the write runs neither dialog button can be pressed.
  await expect(inbox.inProgressButton('approve')).toBeDisabled()
  await expect(inbox.cancelButton).toBeDisabled()
  release()

  await expect(inbox.entryRows).toHaveCount(6)
  await expect(inbox.entryCheckbox(2187)).toHaveCount(0)
  await expect(inbox.result).toContainText('Approved 1 of 1 entry.')
  expect(backend.writes).toEqual([{ id: 2187, command: 'approve' }])
})

test('rejects after a cancelled confirmation and confirms delete separately', async ({
  page,
}) => {
  const inbox = new CheckerInboxPage(page)
  await open(inbox)

  await inbox.entryCheckbox(2187).check()
  await inbox.decide('reject')
  await expect(inbox.confirmDialog).toContainText(
    'They stay in the audit trail as rejected.'
  )
  expect(backend.writes).toHaveLength(0)
  await inbox.cancel()
  expect(backend.writes).toHaveLength(0)

  await inbox.decide('reject')
  await inbox.confirm('reject')
  await expect(inbox.entryRows).toHaveCount(6)

  await inbox.entryCheckbox(2186).check()
  await inbox.decide('delete')
  await expect(inbox.confirmDialog).toContainText('audit')
  expect(backend.writes).toEqual([{ id: 2187, command: 'reject' }])
  await inbox.confirm('delete')
  await expect(inbox.entryRows).toHaveCount(5)
  expect(backend.writes.at(-1)).toEqual({ id: 2186, command: 'delete' })
})

test('select all reports mixed results without retry', async ({ page }) => {
  backend.partial = true
  const inbox = new CheckerInboxPage(page)
  await open(inbox)

  await inbox.selectAllCheckbox.check()
  await expect(inbox.selectionSummary).toHaveText('7 of 7 entries selected')
  await inbox.decide('approve')
  expect(backend.writes).toHaveLength(0)
  await inbox.confirm('approve')

  await expect(inbox.result).toContainText('Approved 6 of 7 entries.')
  await expect(inbox.result).toContainText(
    'Entry 2186: Failed to approve the entry.'
  )
  // 2186 failed and 2185 was accepted without leaving the inbox.
  await expect(inbox.entryRows).toHaveCount(2)
  expect(backend.writes).toHaveLength(7)
  expect(new Set(backend.writes.map(write => write.id)).size).toBe(7)
})

test('handles list errors without enabling stale actions', async ({ page }) => {
  const inbox = new CheckerInboxPage(page)
  await open(inbox)
  await inbox.entryCheckbox(2187).check()
  await inbox.expectDecisionsEnabled()

  backend.listFailure = true
  await inbox.search()
  await expect(inbox.errorMessage).toHaveText(
    'Failed to load the checker inbox.'
  )
  // The failed read leaves the inbox unknown: no entries, and not "empty".
  await expect(inbox.entryRows).toHaveCount(0)
  await expect(inbox.content).not.toContainText(
    'No actions are waiting for approval.'
  )
  await inbox.expectDecisionsDisabled()
  expect(backend.writes).toHaveLength(0)
})

test('offers disabled decisions on an empty inbox, then approves, rejects and deletes requests found by Search', async ({
  page,
}) => {
  const submitted = backend.entries
  backend.entries = []
  const inbox = new CheckerInboxPage(page)
  await inbox.navigate()
  await expect(inbox.content).toContainText(
    'No actions are waiting for approval.'
  )
  await expect(inbox.selectionSummary).toHaveText(
    'Select entries to approve, reject or delete them.'
  )
  await inbox.expectDecisionsDisabled()

  // Other users submit requests for a second approval; Search reads them.
  backend.entries = submitted
  await inbox.search()
  await expect(inbox.entryRows).toHaveCount(7)
  await inbox.expectDecisionsDisabled()

  await inbox.entryCheckbox(2187).check()
  await expect(inbox.selectionSummary).toHaveText('1 of 7 entries selected')
  await inbox.expectDecisionsEnabled()
  await inbox.decide('approve')
  await expect(inbox.confirmDialog).toContainText('Approve 1 entry?')
  await inbox.expectDecisionsOutOfReach()
  expect(backend.writes).toEqual([])
  await inbox.confirm('approve')
  await expect(inbox.entryRows).toHaveCount(6)
  await expect(inbox.entryCheckbox(2187)).toHaveCount(0)

  await inbox.entryCheckbox(2186).check()
  await inbox.decide('reject')
  await expect(inbox.confirmDialog).toContainText('Reject 1 entry?')
  await inbox.confirm('reject')
  await expect(inbox.entryRows).toHaveCount(5)

  await inbox.entryCheckbox(2185).check()
  await inbox.decide('delete')
  await expect(inbox.confirmDialog).toContainText(
    'deleting does not keep them in the audit trail.'
  )
  await inbox.confirm('delete')
  await expect(inbox.entryRows).toHaveCount(4)
  await expect(inbox.result).toContainText('Deleted 1 of 1 entry.')
  expect(backend.writes).toEqual([
    { id: 2187, command: 'approve' },
    { id: 2186, command: 'reject' },
    { id: 2185, command: 'delete' },
  ])
  await expect(inbox.errorMessage).toBeHidden()
})
