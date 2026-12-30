/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, test, type Page } from '@playwright/test'

import { LoginPage } from '../pages/login.page'

/**
 * The Copilot end to end: this app, a real gateway and a real Fineract.
 * Opt-in (COPILOT_LIVE=1), because it needs both running; see "Try the whole
 * chain on your machine" in the README, including the seed script. The
 * gateway's scripted AI is enough: only the language understanding is
 * stand-in, and the phrases below are the ones it knows.
 *
 * It never approves anything: the write it raises is rejected, which changes
 * nothing, so it can run against a shared sandbox again and again.
 */
test.skip(
  process.env.COPILOT_LIVE !== '1',
  'Set COPILOT_LIVE=1 with a gateway and a seeded Fineract running.'
)

// The shared config sends `Accept: application/json` with every request the
// browser makes, which overrides the app's own `text/event-stream` and makes
// the gateway answer 406. This test needs the app's requests as they are.
test.use({ extraHTTPHeaders: {} })

async function ask(page: Page, question: string) {
  const box = page.getByRole('textbox', { name: 'Message to Mifos X Copilot' })
  await box.fill(question)
  await box.press('Enter')
  // The turn is over once the stop button gives way to send again.
  await expect(
    page.getByRole('button', { name: 'Stop generating' })
  ).toBeHidden({ timeout: 60_000 })
}

test('reads a real record, raises a real card, and rejects it', async ({
  page,
}) => {
  const clientId = process.env.COPILOT_CLIENT_ID
  const pendingLoanId = process.env.COPILOT_PENDING_LOAN_ID
  if (!clientId?.match(/^[1-9]\d*$/) || !pendingLoanId?.match(/^[1-9]\d*$/)) {
    throw new Error(
      'Set COPILOT_CLIENT_ID and COPILOT_PENDING_LOAN_ID from the sandbox seed output.'
    )
  }
  const login = new LoginPage(page)
  await login.navigate()
  await login.loginAndWaitForDashboard('mifos', 'password')
  await page.getByRole('button', { name: 'Open Mifos X Copilot' }).click()

  await ask(page, `show client ${clientId}`)
  const record = page
    .getByRole('dialog')
    .locator('dl')
    .filter({ hasText: 'Account No' })
  await expect(record.getByText('Asha', { exact: true })).toBeVisible()

  await ask(page, `approve loan ${pendingLoanId}`)
  const card = page.getByRole('region', {
    name: 'Approve Copilot Test Loan for Asha Copilot Test',
  })
  await expect(card).toBeVisible()
  await expect(card).toContainText('USD 1,500.00')
  // The heading has focus, not Confirm, so a stray Enter does nothing.
  await expect(card.getByRole('heading')).toBeFocused()

  await card.getByRole('button', { name: 'Reject' }).click()
  await expect(
    page.getByText('Rejected: Approve Copilot Test Loan for Asha Copilot Test')
  ).toBeVisible()
  await expect(page.getByText('Nothing was changed.')).toBeVisible()
  await expect(card).toBeHidden()
})
