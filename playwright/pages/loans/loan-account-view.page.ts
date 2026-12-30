/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { LOAN_ACCOUNT_VIEW_SELECTORS } from '../../config/selectors'
import { ROUTES } from '../../config/routes'

/**
 * A client's loan account.
 *
 * In `openMF/web-app` this is the loan account page with its actions
 * menu. This app has no such page for a client's loan yet, only for a
 * group's. What a user has instead is the loan's row in the "Loan
 * Accounts" table of the client page, with one button per action the
 * loan's status allows. This page object is that row.
 *
 * The public methods are those of the Angular `LoanAccountViewPage`, so
 * the loan specs are the same file in both repos. When the loan account
 * page is routed for clients, only this class and `ROUTES.loanAccountView`
 * change.
 */
export class LoanAccountViewPage extends BasePage {
  readonly url: string

  constructor(
    page: Page,
    private readonly clientId: number,
    private readonly loanId: number
  ) {
    super(page)
    this.url = ROUTES.loanAccountView(clientId, loanId)
  }

  /**
   * Fineract numbers accounts as the id padded to nine digits unless an
   * account number format is configured. The E2E stack configures none.
   */
  get accountNumber(): string {
    return String(this.loanId).padStart(9, '0')
  }

  get loanAccountsTable(): Locator {
    return this.page.locator(LOAN_ACCOUNT_VIEW_SELECTORS.loanAccountsTable)
  }

  get loanRow(): Locator {
    return this.loanAccountsTable
      .getByRole('row')
      .filter({ hasText: this.accountNumber })
  }

  actionButton(name: string): Locator {
    const icon = LOAN_ACCOUNT_VIEW_SELECTORS.rowActionIcons[name]
    if (!icon) {
      throw new Error(
        `LoanAccountViewPage: no row button is known for "${name}". ` +
          `Known: ${Object.keys(LOAN_ACCOUNT_VIEW_SELECTORS.rowActionIcons).join(', ')}.`
      )
    }
    return this.loanRow
      .getByRole('button')
      .filter({ has: this.page.locator(icon) })
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(`/clients/${this.clientId}(/general)?$`)
    )
    await this.waitForVisible(this.loanRow, 30000)
  }

  async chooseAction(name: string): Promise<void> {
    const button = this.actionButton(name)
    await this.waitForVisible(button, 10000)
    await button.click()
  }
}
