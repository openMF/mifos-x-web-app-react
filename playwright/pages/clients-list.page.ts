/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from './BasePage'
import { CLIENTS_LIST_SELECTORS } from '../config/selectors'
import { CLIENTS_LIST_STATUS_SELECTORS } from '../config/selectors'
import { ROUTES } from '../config/routes'

/**
 * The clients list. It has the part of the Angular `ClientsListPage`
 * that the shared specs use.
 */
export class ClientsListPage extends BasePage {
  readonly url = ROUTES.clients

  constructor(page: Page) {
    super(page)
  }

  get searchInput(): Locator {
    return this.page.getByPlaceholder(CLIENTS_LIST_SELECTORS.searchPlaceholder)
  }

  get createClientButton(): Locator {
    return this.page.getByRole('button', {
      name: CLIENTS_LIST_SELECTORS.createClientButton,
    })
  }

  /** The row of the client with exactly this name. */
  rowByName(name: string): Locator {
    return this.page
      .getByRole('row')
      .filter({ has: this.page.getByRole('link', { name, exact: true }) })
  }

  async search(query: string): Promise<void> {
    await this.searchInput.fill(query)
    await this.searchInput.press('Enter')
  }

  /** Opens the client page from the row of the client. */
  async openClient(name: string): Promise<void> {
    const row = this.rowByName(name)
    await this.waitForVisible(row, 15000)
    await row.getByRole('link', { name, exact: true }).click()
    await this.page.waitForURL(/\/clients\/\d+\/general$/, { timeout: 30000 })
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(/\/clients(?:\?[^/]*)?$/)
    await this.waitForVisible(this.searchInput, 30000)
  }

  async clickCreateClient(): Promise<void> {
    await this.createClientButton.click()
    await expect(this.page).toHaveURL(/\/clients\/create$/)
  }

  /** The rows of the table that are clients. */
  get clientRows(): Locator {
    return this.page.locator(CLIENTS_LIST_STATUS_SELECTORS.clientRow)
  }

  /** "42694 clients" above the table. */
  get count(): Locator {
    return this.page
      .getByRole('main')
      .getByText(CLIENTS_LIST_STATUS_SELECTORS.countText)
  }

  /** Opens the filter panel and picks the "Pending review" status. */
  async filterByPendingStatus(): Promise<void> {
    const pending = this.page.getByRole('button', {
      name: CLIENTS_LIST_STATUS_SELECTORS.pendingStatusButton,
    })
    if (!(await pending.isVisible())) {
      await this.page
        .getByRole('button', {
          name: CLIENTS_LIST_STATUS_SELECTORS.filtersButton,
        })
        .click()
    }
    await pending.click()
    await expect(pending).toHaveAttribute('aria-pressed', 'true')
  }
}
