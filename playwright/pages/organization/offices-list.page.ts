/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator } from '@playwright/test'

import { BasePage } from '../BasePage'
import { ROUTES } from '../../config/routes'
import { OFFICES_LIST_SELECTORS } from '../../config/selectors'

/**
 * Manage offices (`/organization/offices`). Public methods match the
 * Angular `OfficesListPage` in `openMF/web-app`.
 */
export class OfficesListPage extends BasePage {
  readonly url = ROUTES.offices

  get createOfficeButton(): Locator {
    return this.page.getByRole('button', {
      name: OFFICES_LIST_SELECTORS.createOfficeButton,
    })
  }

  get searchInput(): Locator {
    return this.page.getByPlaceholder(OFFICES_LIST_SELECTORS.searchInput)
  }

  /** The row of the office with the given name. */
  officeRow(name: string): Locator {
    return this.page.getByRole('row').filter({ hasText: name })
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(/\/organization\/offices$/)
    await this.waitForVisible(this.createOfficeButton, 30000)
    await this.waitForVisible(this.searchInput, 15000)
  }

  async search(text: string): Promise<void> {
    await this.searchInput.fill(text)
  }

  async openCreateForm(): Promise<void> {
    await this.createOfficeButton.click()
  }
}
