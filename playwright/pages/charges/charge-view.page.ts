/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { CHARGE_VIEW_SELECTORS } from '../../config/selectors'
import { ROUTES } from '../../config/routes'

/**
 * One charge of a client. The methods it has match the Angular
 * `ChargeViewPage` in `openMF/web-app`.
 *
 * Waive and Delete ask in an alert dialog here; the Angular page acts
 * at once. The Angular page object also fills the pay form, which is
 * left out: this app has no pay form yet.
 */
export class ChargeViewPage extends BasePage {
  readonly url: string

  constructor(
    page: Page,
    private readonly clientId: number,
    private readonly chargeId: number
  ) {
    super(page)
    this.url = ROUTES.clientChargeView(clientId, chargeId)
  }

  private actionButton(name: string): Locator {
    return this.page.getByRole('main').getByRole('button', {
      name,
      exact: true,
    })
  }

  get payButton(): Locator {
    return this.actionButton(CHARGE_VIEW_SELECTORS.payButton)
  }

  get waiveButton(): Locator {
    return this.actionButton(CHARGE_VIEW_SELECTORS.waiveButton)
  }

  get deleteButton(): Locator {
    return this.actionButton(CHARGE_VIEW_SELECTORS.deleteButton)
  }

  /** The app frame around a page. The not-found page is shown without it. */
  get pageContent(): Locator {
    return this.page.getByRole('main')
  }

  /** Heading of the page shown for a path that has no route. */
  get notFoundHeading(): Locator {
    return this.page.getByRole('heading', {
      name: CHARGE_VIEW_SELECTORS.notFoundHeading,
      exact: true,
    })
  }

  /** The three buttons are disabled until the charge is loaded. */
  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(`/clients/${this.clientId}/charges/${this.chargeId}(?:/|$)`)
    )
    await this.waitForVisible(this.deleteButton, 30000)
  }

  /** Clicks a button of the page and confirms in the dialog it opens. */
  private async confirmAction(button: Locator, name: string): Promise<void> {
    await expect(button).toBeEnabled({ timeout: 15000 })
    await button.click()

    const dialog = this.page.getByRole(CHARGE_VIEW_SELECTORS.confirmDialogRole)
    await this.waitForVisible(dialog, 15000)
    await dialog.getByRole('button', { name, exact: true }).click()
    await expect(dialog).toBeHidden({ timeout: 30000 })
  }

  /**
   * Waives the charge. The page stays and reads the charge again, so
   * callers check the result through the API.
   */
  async waiveCharge(): Promise<void> {
    await this.confirmAction(
      this.waiveButton,
      CHARGE_VIEW_SELECTORS.waiveButton
    )
  }

  /** Deletes the charge and waits for the client page. */
  async deleteCharge(): Promise<void> {
    await this.confirmAction(
      this.deleteButton,
      CHARGE_VIEW_SELECTORS.deleteButton
    )
    await this.page.waitForURL(
      new RegExp(`/clients/${this.clientId}/general`),
      { timeout: 30000 }
    )
  }
}
