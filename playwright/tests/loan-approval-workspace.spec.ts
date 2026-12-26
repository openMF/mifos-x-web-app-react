/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, test } from '@playwright/test'

import {
  failBatchesOnTheNetwork,
  loanApprovalBackend,
  type LoanApprovalBackend,
} from '../fixtures/approval-tabs-data'
import {
  mockFineract,
  seedMockedSession,
  type MockedFineract,
} from '../fixtures/mocked-session'
import { LoanApprovalPage } from '../pages/tasks/loan-approval.page'

/**
 * Loan Approval tab, with every Fineract call answered by the spec.
 *
 * React version of `loan-approval-workspace.spec.ts` in openMF/web-app.
 * The React tab is the plain one: the loans pending approval in one
 * table per office, a filter by client name, a checkbox per row and one
 * Approve button that approves the ticked loans in one batch, on the
 * business date, after a confirmation. A test here keeps the title of
 * the web-app test when it still checks the same thing, and a shorter
 * one when a part of it has nothing to run on.
 *
 * Parts of the ported tests that are left out:
 * - search by loan number or product, the Reset button and the purpose
 *   and amount filters: the only filter is the client name
 * - the review step with its dates: the confirmation names a count, and
 *   the batch carries the approval date only, not the expected
 *   disbursement date
 * - the summary cards: the number of rows is checked in their place
 * - "outcome unresolved" and the locked row after a write with an
 *   unknown outcome: the tab shows one message and locks nothing
 * - the lock on the tab links while a batch runs
 *
 * Two tests are marked as failing for a defect of the app. Each says
 * what the tab should do; when the defect is fixed the test passes,
 * which Playwright reports, and the mark is then removed.
 *
 * Web-app tests that are left out:
 * - four dynamic cards, exact currencies, exposure and accessible loan
 *   navigation: no summary cards, no exposure and no loan links
 * - office and product filters use real options and reset the visible
 *   scope: no office or product filter
 * - unsupported product constraints require the existing individual
 *   form: no review step and no link to the individual form
 * - page and office selection, cross-page count, collapse and
 *   pagination: no paging, no selection count and no collapse
 * - changed loan principal after opening confirmation aborts the batch
 *   and requires new confirmation: the loans are not read again before
 *   the batch
 * - invalid approval date prevents confirmation and all financial
 *   writes: no approval date field
 * - partial item failures, missing outcomes and maker-checker commands
 *   remain distinct and locked: the batch is sent as one transaction
 *   and has one outcome, not one per loan
 * - mobile page selection stays visible and the clipped header is
 *   skipped at 390px and 600px: no page selection
 * - approval refresh switches a newly incomplete snapshot to the first
 *   server page: no paging
 * - review preserves a manually edited expected disbursement date: no
 *   expected disbursement date field
 * - server pagination goes beyond 100 pages and labels local-only
 *   filters: no paging; one read of at most 1000 loans
 * - checker-only access cannot initiate approval: not part of this port
 * - responsive blue workspace at 390px, 768px, 1280px and 1920px with
 *   light and dark evidence: no summary cards, no bulk toolbar and no
 *   blue primary button
 */
let backend: LoanApprovalBackend
let fineract: MockedFineract

test.beforeEach(async ({ page }) => {
  backend = loanApprovalBackend()
  await seedMockedSession(page)
  fineract = await mockFineract(page, backend.routes)
})

// A call the backend above does not know, a write included, fails the test.
test.afterEach(() => {
  expect(fineract.unmatched).toEqual([])
})

const FIRST_TWO = ['000000001', '000000002']

async function open(approval: LoanApprovalPage): Promise<void> {
  await approval.navigate()
  await expect(approval.rows).toHaveCount(27)
  // One table per office.
  await expect(approval.officeHeading('Synthetic Central')).toBeVisible()
  await expect(approval.officeHeading('Synthetic East')).toBeVisible()
}

test('searches client names', async ({ page }) => {
  const approval = new LoanApprovalPage(page)
  await open(approval)

  await approval.filterByName('ÉLISE')
  await expect(approval.rows).toHaveCount(3)

  await approval.filterByName('')
  await expect(approval.rows).toHaveCount(27)
  expect(backend.batches).toHaveLength(0)
})

test('synchronizes the filter and the selection', async ({ page }) => {
  const approval = new LoanApprovalPage(page)
  await open(approval)

  await approval.select(['000000001'])
  await approval.filterByName('Synthetic Client 5')
  await expect(approval.rows).toHaveCount(1)
  await expect(approval.checkbox('000000005')).not.toBeChecked()
  expect(backend.batches).toHaveLength(0)
  // Nothing on the screen is ticked, so there is nothing to approve.
  // Marked here, so a failure in the steps above stays a failure.
  test.fail(
    true,
    'MXWAR-491: A loan the filter hides stays selected: Approve stays on and sends the hidden loan.'
  )
  await expect(approval.approveButton).toBeDisabled()
})

test('cancels without writing and submits each command once after confirmation', async ({
  page,
}) => {
  const approval = new LoanApprovalPage(page)
  await open(approval)

  await approval.select(FIRST_TWO)
  await approval.openConfirmation()
  await expect(approval.confirmDialog).toContainText('approve 2 selected loans')
  expect(backend.batches).toHaveLength(0)
  await approval.cancel()
  expect(backend.batches).toHaveLength(0)

  await approval.openConfirmation()
  await approval.confirm()
  await expect(approval.successMessage).toHaveText(
    'Loans approved successfully.'
  )
  expect(backend.batches).toHaveLength(1)
  expect(backend.batches[0]).toHaveLength(2)
  expect(new Set(backend.batches[0].map(item => item.relativeUrl))).toEqual(
    new Set([1, 2].map(id => `loans/${id}?command=approve`))
  )
  for (const item of backend.batches[0]) {
    expect(JSON.parse(item.body)).toMatchObject({
      approvedOnDate: '18 November 2026',
    })
    expect(JSON.parse(item.body)).not.toHaveProperty('approvedLoanAmount')
  }
  await expect(approval.rows).toHaveCount(25)
})

test('locks submission while a confirmed batch is running', async ({
  page,
}) => {
  let release!: () => void
  backend.hold = new Promise<void>(resolve => (release = resolve))
  const approval = new LoanApprovalPage(page)
  await open(approval)

  await approval.select(FIRST_TWO)
  await approval.openConfirmation()
  await approval.confirm()
  await expect(approval.inProgressButton).toBeDisabled()
  await expect(approval.cancelButton).toBeDisabled()
  await expect.poll(() => backend.batches.length).toBe(1)
  release()

  await expect(approval.successMessage).toBeVisible()
  expect(backend.batches).toHaveLength(1)
})

test('does not retry uncertain writes', async ({ page }) => {
  await failBatchesOnTheNetwork(page, backend)
  const approval = new LoanApprovalPage(page)
  await open(approval)

  await approval.select(['000000001'])
  await approval.openConfirmation()
  await approval.confirm()
  await expect(approval.errorMessage).toHaveText('Failed to approve loans.')
  await expect(approval.successMessage).toHaveCount(0)
  expect(backend.batches).toHaveLength(1)

  await page.reload()
  await expect(approval.rows).toHaveCount(27)
  expect(backend.batches).toHaveLength(1)
})

test('does not retry malformed writes', async ({ page }) => {
  backend.mode = 'malformed'
  const approval = new LoanApprovalPage(page)
  await open(approval)

  await approval.select(['000000001'])
  await approval.openConfirmation()
  await approval.confirm()
  // The dialog closes once the answer is handled, whatever it was.
  await expect(approval.confirmDialog).toBeHidden()
  expect(backend.batches).toHaveLength(1)
  // The answer says nothing about the loan, so it is not an approval.
  // Marked here, so a failure in the steps above stays a failure.
  test.fail(
    true,
    'MXWAR-498: A batch answer that is not a list of results is reported as "Loans approved successfully."'
  )
  await expect(approval.successMessage).toHaveCount(0)
  await expect(approval.errorMessage).toBeVisible()
})

test('renders a recoverable list error without stale amounts or writes', async ({
  page,
}) => {
  // The first read fails: an error with Retry, not an empty list.
  backend.listFailure = true
  const approval = new LoanApprovalPage(page)
  await approval.navigate()
  await expect(approval.errorMessage).toContainText(
    'Failed to load loans. Please try again.'
  )
  await expect(approval.rows).toHaveCount(0)
  await expect(approval.emptyMessage).toHaveCount(0)

  backend.listFailure = false
  await approval.retry()
  await expect(approval.rows).toHaveCount(27)
  await expect(approval.row('000000001')).toContainText('1000000.10')
  expect(backend.batches).toHaveLength(0)

  // The read after an approval fails: the batch is done, and the amounts
  // on screen are from before it, so they go.
  await approval.select(['000000001'])
  await approval.openConfirmation()
  backend.listFailure = true
  await approval.confirm()
  await expect(approval.errorMessage).toContainText(
    'Action completed, but the loan list could not be refreshed. Please try again.'
  )
  await expect(approval.rows).toHaveCount(0)
  await expect(approval.content).not.toContainText('1000000.10')
  await expect(approval.emptyMessage).toHaveCount(0)
  expect(backend.batches).toHaveLength(1)

  // Retry reads the list again and sends no second batch.
  backend.listFailure = false
  await approval.retry()
  await expect(approval.rows).toHaveCount(26)
  await expect(approval.row('000000001')).toHaveCount(0)
  await expect(approval.errorMessage).toHaveCount(0)
  expect(backend.batches).toHaveLength(1)
})
