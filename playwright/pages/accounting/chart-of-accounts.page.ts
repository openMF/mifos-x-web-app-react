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
import { CHART_OF_ACCOUNTS_SELECTORS } from '../../config/selectors'

/**
 * Chart of accounts (`/accounting/chart-of-accounts`).
 *
 * Same methods as the page object of the same name in `openMF/web-app`.
 * The table shows ten accounts per page, so an account is looked up
 * through the search box.
 */
export class ChartOfAccountsPage extends BasePage {
  readonly url = ROUTES.chartOfAccounts

  /** Button that opens the create GL account form. */
  get addAccountButton(): Locator {
    return this.page.getByRole('button', {
      name: CHART_OF_ACCOUNTS_SELECTORS.addAccountButton,
    })
  }

  /** Search box that filters by account name or GL code. */
  get searchInput(): Locator {
    return this.page.getByPlaceholder(CHART_OF_ACCOUNTS_SELECTORS.searchInput)
  }

  /** Account rows that match the current search. */
  get accountRows(): Locator {
    return this.page.locator(CHART_OF_ACCOUNTS_SELECTORS.accountRow)
  }

  /** The row of the account with the given GL code. */
  accountRow(glCode: string): Locator {
    return this.accountRows.filter({
      has: this.page.getByRole('cell', { name: glCode, exact: true }),
    })
  }

  /** Waits until the chart of accounts is loaded and interactive. */
  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(/\/accounting\/chart-of-accounts$/)
    await this.waitForVisible(this.addAccountButton, 30000)
    await this.waitForVisible(this.searchInput, 15000)
  }

  /** Filters the accounts by name or GL code. */
  async search(text: string): Promise<void> {
    await this.searchInput.fill(text)
  }

  /** Opens the create GL account form. */
  async openCreateForm(): Promise<void> {
    await this.addAccountButton.click()
  }
}
