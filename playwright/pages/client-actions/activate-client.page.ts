/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { ACTIVATE_CLIENT_SELECTORS } from '../../config/selectors'
import { ROUTES } from '../../config/routes'
import { fillDateField } from '../form-helpers'

export class ActivateClientPage extends BasePage {
  readonly url: string

  constructor(
    page: Page,
    private readonly clientId: number
  ) {
    super(page)
    this.url = ROUTES.clientAction(clientId, 'Activate')
  }

  get activationDateInput(): Locator {
    return this.page.getByLabel(ACTIVATE_CLIENT_SELECTORS.activationDateLabel)
  }

  get confirmButton(): Locator {
    return this.page.getByRole('button', {
      name: ACTIVATE_CLIENT_SELECTORS.confirmButton,
    })
  }

  get cancelButton(): Locator {
    return this.page.getByRole('button', {
      name: ACTIVATE_CLIENT_SELECTORS.cancelButton,
    })
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(new RegExp(`${this.url}$`))
    await this.waitForVisible(this.activationDateInput, 30000)
  }

  async submitActivation({
    activationDate,
  }: {
    activationDate: string
  }): Promise<void> {
    await fillDateField(this.activationDateInput, activationDate)
    await expect(this.confirmButton).toBeEnabled()
    await this.confirmButton.click()
  }

  async waitForCancelNavigation(): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(`/clients/${this.clientId}(/general)?$`)
    )
  }
}
