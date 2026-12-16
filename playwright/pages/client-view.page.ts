/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from './BasePage'
import { CLIENT_VIEW_SELECTORS } from '../config/selectors'
import { ROUTES } from '../config/routes'

/**
 * The client page. Public methods match the Angular `ClientViewPage` in
 * `openMF/web-app`, so the lifecycle specs are the same file in both
 * repos.
 */
export class ClientViewPage extends BasePage {
  readonly url: string

  constructor(
    page: Page,
    private readonly clientId: number
  ) {
    super(page)
    this.url = ROUTES.clientView(clientId)
  }

  get clientActionsButton(): Locator {
    return this.page.locator(CLIENT_VIEW_SELECTORS.actionsButton).first()
  }

  actionMenuItem(name: string): Locator {
    return this.page.getByRole('menuitem', { name, exact: true })
  }

  /** "Status: Active", "Status: Pending", ... */
  get statusBadge(): Locator {
    return this.page
      .getByRole('main')
      .getByText(CLIENT_VIEW_SELECTORS.statusText)
  }

  get successSnackbar(): Locator {
    return this.page.locator(CLIENT_VIEW_SELECTORS.successSnackbar)
  }

  tab(name: string): Locator {
    return this.page
      .getByRole('main')
      .getByRole(CLIENT_VIEW_SELECTORS.tabRole, { name, exact: true })
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(`/clients/${this.clientId}(/general)?$`)
    )
    await this.waitForVisible(this.clientActionsButton, 30000)
    await this.waitForVisible(this.statusBadge, 30000)
  }

  async openActionsMenu(): Promise<void> {
    await this.clientActionsButton.click()
    await this.page
      .getByRole('menu')
      .first()
      .waitFor({ state: 'visible', timeout: 10000 })
  }

  /**
   * Picks an action from the header menu. An action that is not at the
   * top level is looked for in the submenus.
   */
  async chooseAction(name: string): Promise<void> {
    await this.openActionsMenu()
    const target = this.actionMenuItem(name)
    if (await target.isVisible()) {
      await target.click()
      return
    }
    for (const trigger of CLIENT_VIEW_SELECTORS.submenuTriggers) {
      const submenu = this.actionMenuItem(trigger)
      if (!(await submenu.isVisible())) {
        continue
      }
      await submenu.click()
      if (await target.isVisible()) {
        await target.click()
        return
      }
    }
    throw new Error(
      `ClientViewPage.chooseAction: "${name}" is not in the client menu or ` +
        `its submenus. The menu only lists actions valid for the client's status.`
    )
  }

  async gotoTab(name: string): Promise<void> {
    const tab = this.tab(name)
    await this.waitForVisible(tab, 10000)
    await tab.click()
  }
}
