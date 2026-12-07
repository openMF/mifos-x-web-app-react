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

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(/\/clients(?:\?[^/]*)?$/)
    await this.waitForVisible(this.searchInput, 30000)
  }

  async clickCreateClient(): Promise<void> {
    await this.createClientButton.click()
    await expect(this.page).toHaveURL(/\/clients\/create$/)
  }
}
