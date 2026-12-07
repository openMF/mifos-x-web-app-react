/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { WITHDRAW_CLIENT_SELECTORS } from '../../config/selectors'
import { ROUTES } from '../../config/routes'
import { fillDateField, selectOption } from '../form-helpers'

export class WithdrawClientPage extends BasePage {
  readonly url: string

  constructor(
    page: Page,
    private readonly clientId: number
  ) {
    super(page)
    this.url = ROUTES.clientAction(clientId, 'Withdraw')
  }

  get dateInput(): Locator {
    return this.page.getByLabel(WITHDRAW_CLIENT_SELECTORS.dateLabel)
  }

  get reasonSelect(): Locator {
    return this.page.getByRole('combobox', {
      name: WITHDRAW_CLIENT_SELECTORS.reasonLabel,
    })
  }

  get confirmButton(): Locator {
    return this.page.getByRole('button', {
      name: WITHDRAW_CLIENT_SELECTORS.confirmButton,
    })
  }

  get cancelButton(): Locator {
    return this.page.getByRole('button', {
      name: WITHDRAW_CLIENT_SELECTORS.cancelButton,
    })
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(new RegExp(`${this.url}$`))
    await this.waitForVisible(this.dateInput, 30000)
  }

  async submitWithdrawal({
    withdrawalDate,
    reasonName,
  }: {
    withdrawalDate: string
    reasonName: string
  }): Promise<void> {
    await fillDateField(this.dateInput, withdrawalDate)
    await selectOption(this.page, this.reasonSelect, reasonName)
    await expect(this.confirmButton).toBeEnabled()
    await this.confirmButton.click()
  }

  async waitForCancelNavigation(): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(`/clients/${this.clientId}(/general)?$`)
    )
  }
}
