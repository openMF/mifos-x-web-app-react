/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { SAVINGS_ACCOUNT_VIEW_SELECTORS } from '../../config/selectors'
import { ROUTES } from '../../config/routes'

/**
 * The savings account page. Public methods match the Angular
 * `SavingsAccountViewPage` in `openMF/web-app`.
 */
export class SavingsAccountViewPage extends BasePage {
  readonly url: string

  constructor(
    page: Page,
    private readonly clientId: number,
    private readonly savingsId: number
  ) {
    super(page)
    this.url = ROUTES.savingsAccountView(clientId, savingsId)
  }

  get actionsButton(): Locator {
    return this.page
      .locator(SAVINGS_ACCOUNT_VIEW_SELECTORS.actionsButton)
      .first()
  }

  get moreMenuItem(): Locator {
    return this.actionMenuItem(
      SAVINGS_ACCOUNT_VIEW_SELECTORS.moreSubmenuTrigger
    )
  }

  actionMenuItem(name: string): Locator {
    return this.page.getByRole('menuitem', { name, exact: true })
  }

  /** The header line with the current and available balance. */
  get accountOverview(): Locator {
    return this.page
      .getByRole('main')
      .getByText(SAVINGS_ACCOUNT_VIEW_SELECTORS.accountBalanceText)
      .first()
  }

  get successSnackbar(): Locator {
    return this.page.locator(SAVINGS_ACCOUNT_VIEW_SELECTORS.successSnackbar)
  }

  tab(name: string): Locator {
    return this.page
      .getByRole('main')
      .getByRole(SAVINGS_ACCOUNT_VIEW_SELECTORS.tabRole, { name, exact: true })
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(
        `/clients/${this.clientId}/savings-accounts/${this.savingsId}(?:/|$)`
      )
    )
    await this.waitForVisible(this.actionsButton, 30000)
    // The header and its menu are drawn before the account is. Until the
    // account has arrived, the menu lists none of its actions.
    await this.waitForVisible(
      this.page
        .getByRole('main')
        .getByText(SAVINGS_ACCOUNT_VIEW_SELECTORS.loadedAccountNoText),
      30000
    )
  }

  async openActionsMenu(): Promise<void> {
    await this.actionsButton.click()
    await this.page
      .getByRole('menu')
      .first()
      .waitFor({ state: 'visible', timeout: 10000 })
  }

  async chooseAction(name: string): Promise<void> {
    await this.openActionsMenu()
    const topLevel = this.actionMenuItem(name)
    if (await topLevel.isVisible()) {
      await topLevel.click()
      return
    }
    await this.waitForVisible(this.moreMenuItem, 10000)
    await this.moreMenuItem.click()
    await this.waitForVisible(this.actionMenuItem(name), 10000)
    await this.actionMenuItem(name).click()
  }

  async gotoTab(name: string): Promise<void> {
    const tab = this.tab(name)
    await this.waitForVisible(tab, 10000)
    await tab.click()
  }
}
