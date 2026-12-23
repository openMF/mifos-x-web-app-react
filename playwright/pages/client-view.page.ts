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
import { CLIENT_APPLICATIONS_SELECTORS } from '../config/selectors'
import { CLIENT_VIEW_DETAIL_SELECTORS } from '../config/selectors'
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
    // "Status:" is on the page before the client is. Until the client has
    // arrived, the tabs and the header menu link to /clients/undefined.
    await this.waitForClientLoaded()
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

  /**
   * The entry of the header menu that lists the new account
   * applications (loan, savings, share, deposits).
   */
  get applicationsMenuItem(): Locator {
    return this.actionMenuItem(
      CLIENT_APPLICATIONS_SELECTORS.applicationsSubmenuTrigger
    )
  }

  /**
   * Opens a new account application from the header menu and waits for
   * its page.
   */
  async openApplication(name: string, urlPattern: RegExp): Promise<void> {
    await this.openActionsMenu()
    await this.waitForVisible(this.applicationsMenuItem, 10000)
    await this.applicationsMenuItem.click()

    const entry = this.actionMenuItem(name)
    await this.waitForVisible(entry, 10000)
    await Promise.all([
      this.page.waitForURL(urlPattern, { timeout: 30000 }),
      entry.click(),
    ])
  }

  async openNewSavingsApplication(): Promise<void> {
    await this.openApplication(
      CLIENT_APPLICATIONS_SELECTORS.newSavingsAccountMenuItem,
      new RegExp(`/clients/${this.clientId}/savings-accounts/create`)
    )
  }

  /**
   * The rows of the "Saving Accounts" table with this product. The
   * table lists the accounts that are not closed.
   */
  savingsAccountRow(productName: string): Locator {
    return this.page
      .locator(CLIENT_APPLICATIONS_SELECTORS.savingsAccountsTable)
      .getByRole('row')
      .filter({
        has: this.page.getByRole('cell', { name: productName, exact: true }),
      })
  }

  /**
   * Opens the client's savings account of this product from the "Saving
   * Accounts" table. Fails when the client has more than one.
   */
  async openSavingsAccount(productName: string): Promise<void> {
    const row = this.savingsAccountRow(productName)
    await this.waitForVisible(row, 30000)
    await Promise.all([
      this.page.waitForURL(
        new RegExp(`/clients/${this.clientId}/savings-accounts/\\d+/general`),
        { timeout: 30000 }
      ),
      row.getByRole('cell', { name: productName, exact: true }).click(),
    ])
  }

  /** The "Actions" entry of the header menu. It opens a submenu. */
  get actionsMenuItem(): Locator {
    return this.actionMenuItem(
      CLIENT_VIEW_DETAIL_SELECTORS.actionsSubmenuTrigger
    )
  }

  get personalDataTab(): Locator {
    return this.tab(CLIENT_VIEW_DETAIL_SELECTORS.personalDataTab)
  }

  /**
   * The closed date on the Personal Data tab. The tab leaves the field
   * out for a client that is not closed.
   */
  closedDateValue(): Locator {
    return this.page.locator(CLIENT_VIEW_DETAIL_SELECTORS.closedDateValue)
  }

  /**
   * Waits until the page has the client. The header, the menu and the
   * tabs are drawn before that, with links that have no client id yet.
   */
  async waitForClientLoaded(): Promise<void> {
    await this.waitForVisible(
      this.page
        .getByRole('main')
        .getByText(CLIENT_VIEW_DETAIL_SELECTORS.loadedStatusText),
      30000
    )
  }

  /**
   * Holds back the answer to the request for this client until the
   * returned function is called. Lets a spec use the page while the
   * client is still loading.
   */
  async holdClientRequest(): Promise<() => void> {
    let release: () => void = () => undefined
    const held = new Promise<void>(resolve => {
      release = resolve
    })
    await this.page.route(
      url => this.isClientRequest(url),
      async route => {
        await held
        await route.continue()
      }
    )
    return release
  }

  /** True for the address of the request for this client. */
  private isClientRequest(url: URL): boolean {
    return new RegExp(`/api/v1/clients/${this.clientId}$`).test(url.pathname)
  }

  /**
   * Opens the client page with the answer to the request for this
   * client held back, and returns once the page has asked for the
   * client. By then the page has drawn what it shows while the client
   * is loading. Call the returned function to let the client through.
   */
  async navigateHoldingClient(): Promise<() => void> {
    const release = await this.holdClientRequest()
    const asked = this.page.waitForRequest(
      request => this.isClientRequest(new URL(request.url())),
      { timeout: 30000 }
    )
    await this.page.goto(this.url)
    await asked
    return release
  }

  /**
   * Clicks the Personal Data tab if the page offers it right now, that
   * is if the tab is there and enabled. Does not wait for the tab, so
   * it is safe while the client is loading. Returns whether it clicked.
   */
  async clickPersonalDataTabIfOffered(): Promise<boolean> {
    const tab = this.personalDataTab
    if (!(await tab.isVisible()) || !(await tab.isEnabled())) {
      return false
    }
    await tab.click({ timeout: 5000 })
    return true
  }

  /** Opens the header menu and its Actions submenu. */
  async openActionsSubmenu(): Promise<void> {
    await this.waitForClientLoaded()
    await this.openActionsMenu()
    await this.actionsMenuItem.click()
    await expect(this.actionsMenuItem).toHaveAttribute('aria-expanded', 'true')
  }

  /**
   * Closes the header menu if it is open. While the menu is open the
   * rest of the page takes no click.
   */
  async dismissOverlay(): Promise<void> {
    const menu = this.page.getByRole('menu').first()
    await expect(async () => {
      if (await menu.isVisible()) {
        await this.page.keyboard.press('Escape')
      }
      await expect(menu).toBeHidden({ timeout: 1000 })
    }).toPass({ timeout: 10000 })
  }

  /** Opens the Personal Data tab and waits for its fields. */
  async gotoPersonalDataTab(): Promise<void> {
    await this.waitForClientLoaded()
    await this.personalDataTab.click()
    await expect(this.page).toHaveURL(
      new RegExp(`${ROUTES.clientPersonalData(this.clientId)}$`)
    )
    await this.waitForVisible(
      this.page.locator(CLIENT_VIEW_DETAIL_SELECTORS.personalDataLoadedField),
      30000
    )
  }
}
