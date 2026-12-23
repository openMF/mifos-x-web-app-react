/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { AUDIT_TRAILS_SELECTORS } from '../../config/selectors'
import { ROUTES } from '../../config/routes'

/**
 * System > Audit Trails: the filter form, the table and the pager.
 *
 * React only. The Angular app has an audit workspace instead, which its
 * spec drives without a page object.
 */
export class AuditTrailsPage extends BasePage {
  readonly url = ROUTES.auditTrails

  constructor(page: Page) {
    super(page)
  }

  get heading(): Locator {
    return this.page.getByRole('heading', {
      name: AUDIT_TRAILS_SELECTORS.heading,
      exact: true,
    })
  }

  /** The rows that are audit entries. */
  get entryRows(): Locator {
    return this.page.locator(AUDIT_TRAILS_SELECTORS.entryRow)
  }

  /** The row of the entry with this id. The id is the first cell. */
  entryRow(id: number): Locator {
    return this.entryRows.filter({
      has: this.page
        .getByRole('cell')
        .first()
        .getByText(String(id), { exact: true }),
    })
  }

  get resourceIdInput(): Locator {
    return this.page.getByLabel(AUDIT_TRAILS_SELECTORS.resourceIdInput, {
      exact: true,
    })
  }

  get fromDateInput(): Locator {
    return this.page.getByLabel(AUDIT_TRAILS_SELECTORS.fromDateInput, {
      exact: true,
    })
  }

  get toDateInput(): Locator {
    return this.page.getByLabel(AUDIT_TRAILS_SELECTORS.toDateInput, {
      exact: true,
    })
  }

  get searchButton(): Locator {
    return this.page.getByRole('button', {
      name: AUDIT_TRAILS_SELECTORS.searchButton,
      exact: true,
    })
  }

  get nextPageButton(): Locator {
    return this.page.getByRole('button', {
      name: AUDIT_TRAILS_SELECTORS.nextPageButton,
      exact: true,
    })
  }

  /** "27 entries, Page 2 of 3". */
  get pager(): Locator {
    return this.page
      .getByRole('main')
      .getByText(AUDIT_TRAILS_SELECTORS.pagerText)
  }

  get dateRangeError(): Locator {
    return this.page
      .getByRole('main')
      .getByText(AUDIT_TRAILS_SELECTORS.dateRangeError, { exact: true })
  }

  get loadError(): Locator {
    return this.page
      .getByRole('main')
      .getByText(AUDIT_TRAILS_SELECTORS.loadError, { exact: true })
  }

  async waitForLoad(): Promise<void> {
    await this.waitForVisible(this.heading, 30000)
    await expect(
      this.page.getByRole('cell', {
        name: AUDIT_TRAILS_SELECTORS.loadingText,
        exact: true,
      })
    ).toBeHidden()
  }

  /** Picks `option` in the filter dropdown labelled `label`. */
  async selectFilter(label: string, option: string): Promise<void> {
    await this.page.getByRole('combobox', { name: label, exact: true }).click()
    await this.page.getByRole('option', { name: option, exact: true }).click()
  }

  async selectUser(username: string): Promise<void> {
    await this.selectFilter(AUDIT_TRAILS_SELECTORS.userDropdown, username)
  }

  async selectEntity(entityName: string): Promise<void> {
    await this.selectFilter(AUDIT_TRAILS_SELECTORS.entityDropdown, entityName)
  }

  /** Dates as `yyyy-MM-dd`. */
  async fillDateRange(from: string, to: string): Promise<void> {
    await this.fromDateInput.fill(from)
    await this.toDateInput.fill(to)
  }

  /** The filters apply on Search, not when a field changes. */
  async search(): Promise<void> {
    await this.searchButton.click()
  }

  async gotoNextPage(): Promise<void> {
    await this.nextPageButton.click()
  }

  /** Opens the page of an entry with a click on its row. */
  async openEntry(id: number): Promise<void> {
    await this.entryRow(id).click()
  }

  /** Opens the page of an entry from the keyboard: focus on the row, Enter. */
  async openEntryWithKeyboard(id: number): Promise<void> {
    const row = this.entryRow(id)
    await row.focus()
    await expect(row).toBeFocused()
    await this.page.keyboard.press('Enter')
  }
}
