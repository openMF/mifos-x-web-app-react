/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, test } from '@playwright/test'

import {
  clientApprovalBackend,
  type ApprovalBackend,
  type PendingClient,
} from '../fixtures/approval-tabs-data'
import {
  mockFineract,
  seedMockedSession,
  type MockedFineract,
} from '../fixtures/mocked-session'
import { ClientApprovalPage } from '../pages/tasks/client-approval.page'

/**
 * Client Approval tab, with every Fineract call answered by the spec.
 *
 * React version of `client-approval-workspace.spec.ts` in
 * openMF/web-app. The React tab is the plain one: the pending clients
 * in one table per office, a filter by name, a checkbox per row and one
 * Approve button that activates the ticked clients in one batch, on the
 * business date, after a confirmation. A test here keeps the title of
 * the web-app test when it still checks the same thing, and a shorter
 * one when a part of it has nothing to run on.
 *
 * Parts of the ported tests that are left out:
 * - search by account number, the Reset button and the office and staff
 *   filters: the only filter is the name
 * - the summary cards: the number of rows is checked in their place
 * - the Approve button of a row: there is one Approve button, and its
 *   confirmation names a count, not the client or the activation date
 *
 * Web-app tests that are left out:
 * - responsive blue workspace at 390px, 768px, 1280px, 1447px and
 *   1920px: no summary cards, no visible range, no selection count and
 *   no blue primary button
 * - finds an exact alphanumeric account without treating it only as a
 *   client name: no search by account number
 * - keeps name search usable after exact lookup failure and reports
 *   account-only failure: no search by account number
 * - recovers the table after correcting an invalid submitted-from date:
 *   no submitted date filter
 * - filters verified complete submission dates and preserves summary
 *   scope: no submitted date filter and no summary cards
 * - collapses groups and clears page selections when paginating: the
 *   office tables do not collapse and there is no paging
 * - reports partial and missing outcomes without automatic
 *   resubmission: the batch is sent as one transaction and has one
 *   outcome, not one per client
 * - assigns staff separately only to successful activations and
 *   preserves assignment failures: no staff assignment
 * - individual approval ignores a staff choice made for the bulk
 *   selection: no staff assignment and no Approve button per row
 * - allows correcting the shared activation date after clearing
 *   selection before individual approval: no activation date field
 * - recovers the last valid server page when pending records shrink: no
 *   paging
 * - uses server paging above 1000 and disables incomplete metrics and
 *   date filters: no paging; one read of at most 1000 clients
 * - supports dark mode with readable selected rows and blue actions: a
 *   selected row has no style of its own, and no bulk toolbar
 * - permits approval while keeping staff assignment unavailable: not
 *   part of this port
 * - hides approval and staff assignment and prevents selection
 *   (read-only): not part of this port
 * - captures the unmodified before screen with the same synthetic data:
 *   an evidence capture, skipped unless WEB1473_BEFORE_URL is set
 */
let backend: ApprovalBackend<PendingClient>
let fineract: MockedFineract

test.beforeEach(async ({ page }) => {
  backend = clientApprovalBackend()
  await seedMockedSession(page)
  fineract = await mockFineract(page, backend.routes)
})

// A call the backend above does not know, a write included, fails the test.
test.afterEach(() => {
  expect(fineract.unmatched).toEqual([])
})

const FIRST_THREE = ['000000001', '000000002', '000000003']

async function open(approval: ClientApprovalPage): Promise<void> {
  await approval.navigate()
  await expect(approval.rows).toHaveCount(27)
  // One table per office.
  await expect(approval.officeHeading('Synthetic Central')).toBeVisible()
  await expect(approval.officeHeading('Synthetic East')).toBeVisible()
}

test('searches accented names and clears the filter', async ({ page }) => {
  const approval = new ClientApprovalPage(page)
  await open(approval)

  await approval.filterByName('Élise')
  await expect(approval.rows).toHaveCount(1)
  await expect(approval.rows).toContainText('000000001')

  await approval.filterByName('')
  await expect(approval.rows).toHaveCount(27)
})

test('confirms batch activation, updates the list, and leaves staff unchanged', async ({
  page,
}) => {
  const approval = new ClientApprovalPage(page)
  await open(approval)

  await approval.select(FIRST_THREE)
  await approval.openConfirmation()
  await expect(approval.confirmDialog).toContainText(
    'approve 3 selected clients'
  )
  expect(backend.batches).toHaveLength(0)
  await approval.confirm()

  await expect(approval.successMessage).toHaveText(
    'Selected clients approved successfully.'
  )
  await expect(approval.rows).toHaveCount(24)
  expect(backend.batches).toHaveLength(1)
  const batch = backend.batches[0]
  expect(new Set(batch.map(item => item.requestId)).size).toBe(3)
  expect(new Set(batch.map(item => item.relativeUrl))).toEqual(
    new Set([1, 2, 3].map(id => `clients/${id}?command=activate`))
  )
  for (const item of batch) {
    expect(JSON.parse(item.body)).toEqual({
      activationDate: '18 November 2026',
      dateFormat: 'dd MMMM yyyy',
      locale: 'en',
    })
  }
  // Staff is left alone: nothing is written to a client outside the batch.
  expect(fineract.calls('POST', /^\/clients\//)).toEqual([])
})

test('approval requires confirmation, supports cancellation and prevents duplicate writes', async ({
  page,
}) => {
  const approval = new ClientApprovalPage(page)
  await open(approval)

  await approval.select(['000000001'])
  await approval.openConfirmation()
  await expect(approval.confirmDialog).toContainText(
    'approve 1 selected client?'
  )
  await approval.cancel()
  expect(backend.batches).toEqual([])

  let release!: () => void
  backend.hold = new Promise(resolve => (release = resolve))
  await approval.openConfirmation()
  await approval.confirm()
  // While the batch runs neither dialog button can be pressed.
  await expect(approval.inProgressButton).toBeDisabled()
  await expect(approval.cancelButton).toBeDisabled()
  await expect.poll(() => backend.batches.length).toBe(1)
  release()

  await expect(approval.successMessage).toHaveText(
    'Selected clients approved successfully.'
  )
  await expect(approval.rows).toHaveCount(26)
  expect(backend.batches).toHaveLength(1)
  expect(backend.batches[0].map(item => item.relativeUrl)).toEqual([
    'clients/1?command=activate',
  ])
})

test('shows a retryable API error instead of an empty queue', async ({
  page,
}) => {
  backend.listFailure = true
  const approval = new ClientApprovalPage(page)
  await approval.navigate()
  await expect(approval.errorMessage).toContainText(
    'Failed to load clients. Please try again.'
  )
  await expect(approval.emptyMessage).toHaveCount(0)

  backend.listFailure = false
  await approval.retry()
  await expect(approval.rows).toHaveCount(27)
  await expect(approval.errorMessage).toHaveCount(0)
})
