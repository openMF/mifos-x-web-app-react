/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { Locator, Page } from '@playwright/test'

/**
 * Form helpers for this app's inputs. Same names and arguments as
 * `openMF/web-app:playwright/pages/material-form-helpers.ts`, so a page
 * object reads the same in both repos.
 */

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]

/**
 * The specs write dates the way Fineract takes them, "05 January 2024".
 * The date inputs of this app are native `type="date"` inputs, which
 * take "2024-01-05".
 */
export function toIsoDate(date: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return date
  }
  const match = /^(\d{1,2}) ([A-Za-z]+) (\d{4})$/.exec(date.trim())
  const month = match ? MONTHS.indexOf(match[2].toLowerCase()) : -1
  if (!match || month < 0) {
    throw new Error(
      `toIsoDate: expected "DD MMMM YYYY" or "YYYY-MM-DD", got "${date}"`
    )
  }
  return `${match[3]}-${String(month + 1).padStart(2, '0')}-${match[1].padStart(2, '0')}`
}

export async function fillDateField(
  input: Locator,
  date: string
): Promise<void> {
  await input.fill(toIsoDate(date))
  await input.blur()
}

export async function fillIfVisible(
  input: Locator,
  value: string | undefined
): Promise<void> {
  if (value === undefined) {
    return
  }
  if (await input.isVisible()) {
    await input.fill(value)
  }
}

/** Opens a select and picks the option with this name. */
export async function selectOption(
  page: Page,
  dropdown: Locator,
  optionName: string
): Promise<void> {
  await dropdown.click()
  await page.getByRole('option', { name: optionName, exact: true }).click()
}

/** Opens a select and picks its first option. */
export async function selectFirstOption(
  page: Page,
  dropdown: Locator
): Promise<void> {
  await dropdown.click()
  const option = page.getByRole('option').first()
  await option.waitFor({ state: 'visible', timeout: 15000 })
  await option.click()
}
