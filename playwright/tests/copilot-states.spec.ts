/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/**
 * Every Copilot state, rendered by the dev-only states page from recorded
 * gateway replies, and scanned for accessibility problems. Needs no
 * backend. The page exists in dev builds only, so against a production
 * build (`vite preview`) the test skips itself.
 */
async function openStates(page: Page, theme: 'light' | 'dark') {
  // The app reads its theme from here before the first render.
  await page.addInitScript(value => {
    localStorage.setItem('theme', value)
  }, theme)
  await page.goto('/dev/copilot-states')
  const title = page.getByRole('heading', { level: 1, name: 'Copilot states' })
  const present = await title
    .waitFor({ timeout: 15000 })
    .then(() => true)
    .catch(() => false)
  test.skip(!present, 'The states page exists in dev builds only.')
}

for (const theme of ['light', 'dark'] as const) {
  test(`Copilot states render and pass an accessibility scan (${theme})`, async ({
    page,
  }) => {
    await openStates(page, theme)

    // Each state is a region named by its title.
    const states = page.getByRole('main').getByRole('region')
    expect(await states.count()).toBeGreaterThan(10)
    for (const state of await states.all()) {
      await expect(state).toBeVisible()
    }
    // The receipt after a confirmed write, as one concrete check.
    await expect(
      page.locator('#approved').getByRole('heading', { name: 'Loan updated' })
    ).toBeVisible()

    // A write waiting for the officer, and what follows a lost answer.
    await expect(
      page.locator('#approval').getByRole('button', { name: 'Confirm' })
    ).toBeVisible()
    await expect(page.locator('#approval [data-card-id]')).toContainText(
      /\d:\d\d left/
    )
    await expect(page.locator('#card-expired')).toContainText(
      'This confirmation has expired. Nothing was changed.'
    )
    await expect(
      page.locator('#card-expired').getByRole('button', { name: 'Ask again' })
    ).toBeVisible()
    await expect(
      page.locator('#approved [data-decision="approve"]')
    ).toContainText('Confirmed')
    await expect(
      page.locator('#rejected [data-decision="reject"]')
    ).toContainText('Nothing was changed.')
    await expect(
      page.locator('#card-expired').getByRole('button', { name: 'Confirm' })
    ).toHaveCount(0)
    await expect(
      page.locator('#checked-ran [data-outcome="ran"]')
    ).toContainText('this change was made. Do not ask again')
    await expect(
      page
        .locator('#checked-ran')
        .getByRole('link', { name: 'Open the client' })
    ).toBeVisible()
    await expect(
      page.locator('#checked-not-run [data-outcome="notRun"]')
    ).toContainText('It may still go through.')
    await expect(
      page
        .locator('#checked-not-run')
        .getByRole('button', { name: 'Ask again' })
    ).toHaveCount(0)

    // The launcher's status pill, in each thing it can say. Each is read
    // from the pill's own button: a section's heading says the same words
    // whether or not the pill rendered.
    const pill = (id: string) =>
      page.locator(`#${id}`).locator('button[data-content]')
    await expect(pill('pill-working')).toContainText('Working on your question')
    await expect(pill('pill-ready')).toContainText('Reply ready')
    await expect(pill('pill-ready')).toContainText('Loan account 000004521')
    await expect(pill('pill-approval')).toContainText('Confirmation needed')
    await expect(pill('pill-approval')).toContainText(/\d:\d\d left/)
    await expect(pill('pill-expired')).toContainText('Confirmation expired')
    await expect(pill('pill-expired')).toContainText('Ask again to start over.')

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(
      results.violations.map(v => ({
        id: v.id,
        nodes: v.nodes.map(n => n.target.join(' ')),
      }))
    ).toEqual([])
  })
}

test('reviews the cancellation warning and structured record in all four languages', async ({
  page,
}) => {
  await openStates(page, 'light')
  const preview = page.locator('#discard-approval')
  const record = page.locator('#record-details')
  const warning = page.getByRole('alertdialog')

  await page.getByRole('button', { name: 'Dark theme' }).click()
  await expect(page.getByRole('button', { name: 'Light theme' })).toBeVisible()

  for (const [language, title, details] of [
    ['en-US', 'Send a new message?', 'Record details'],
    ['es-ES', '¿Enviar un mensaje nuevo?', 'Detalles del registro'],
    ['fr-FR', 'Envoyer un nouveau message ?', 'Détails de la fiche'],
    ['it-IT', 'Inviare un nuovo messaggio?', 'Dettagli del record'],
  ]) {
    await page.getByLabel('Language').selectOption(language)
    await expect(record.getByText(details, { exact: true })).toBeVisible()
    await preview.getByRole('textbox').press('Enter')
    await expect(warning.getByRole('heading', { name: title })).toBeVisible()
    await warning.press('Escape')
    await expect(warning).toBeHidden()
    await expect(preview.getByRole('textbox')).toBeFocused()
    await expect(preview.getByRole('textbox')).toHaveValue(
      'Show the repayment schedule'
    )
  }

  await page.getByLabel('Language').selectOption('en-US')
  await record.locator('summary').filter({ hasText: 'Status' }).click()
  await expect(record.getByText('Active', { exact: true }).last()).toBeVisible()
  await expect(record.locator('pre')).toHaveCount(0)

  await preview.getByRole('textbox').press('Enter')
  await expect(
    warning.getByRole('button', { name: 'Keep the confirmation' })
  ).toBeFocused()
  await warning.getByRole('button', { name: 'Send anyway' }).click()
  await expect(preview.getByRole('button', { name: 'Confirm' })).toHaveCount(0)
  await expect(preview.getByRole('textbox')).toHaveValue('')
})
