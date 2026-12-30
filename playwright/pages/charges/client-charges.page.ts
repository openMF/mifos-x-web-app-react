/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { CLIENT_CHARGES_SELECTORS } from '../../config/selectors'
import { ROUTES } from '../../config/routes'

/**
 * The "Upcoming Charges" table on the client page. The methods it has
 * match the Angular `ClientChargesPage` in `openMF/web-app`.
 *
 * The Angular page object also pays and waives from a row and opens the
 * charges overview. Those are left out: this app has no route for them
 * yet (the Charges Overview button is disabled).
 */
export class ClientChargesPage extends BasePage {
  readonly url: string

  constructor(
    page: Page,
    private readonly clientId: number
  ) {
    super(page)
    this.url = ROUTES.clientView(clientId)
  }

  /** All rows of the Upcoming Charges table. */
  get chargeRows(): Locator {
    return this.page.locator(CLIENT_CHARGES_SELECTORS.chargeRow)
  }

  /** The row of the charge with this name. */
  chargeRowByName(chargeName: string): Locator {
    return this.chargeRows.filter({ hasText: chargeName }).first()
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(`/clients/${this.clientId}/general`)
    )
  }

  async waitForCharge(chargeName: string): Promise<void> {
    await expect(this.chargeRowByName(chargeName)).toBeVisible({
      timeout: 30000,
    })
  }

  /**
   * The text of one cell of a charge's row. The columns are Name, Due as
   * of, Due, Paid, Waived, Outstanding and Actions, counted from 0.
   */
  async getChargeCellText(
    chargeName: string,
    columnIndex: number
  ): Promise<string> {
    const cell = this.chargeRowByName(chargeName)
      .getByRole('cell')
      .nth(columnIndex)
    return (await cell.innerText()).trim()
  }
}
