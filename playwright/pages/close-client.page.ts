/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from './BasePage'
import { CLOSE_CLIENT_SELECTORS } from '../config/selectors'
import { ROUTES } from '../config/routes'
import { fillDateField, selectOption } from './form-helpers'

/**
 * The close-client form. Public methods match the Angular
 * `CloseClientPage` in `openMF/web-app`.
 *
 * The date field is a native date input, so a date is typed with
 * `fillClosureDate`, which takes the "03 January 2024" form the specs
 * use. The form opens with today's date in it.
 */
export class CloseClientPage extends BasePage {
  readonly url: string

  constructor(
    page: Page,
    private readonly clientId: number
  ) {
    super(page)
    this.url = ROUTES.clientAction(clientId, 'Close')
  }

  get closureDateInput(): Locator {
    return this.page.getByLabel(CLOSE_CLIENT_SELECTORS.dateLabel)
  }

  get closureReasonSelect(): Locator {
    return this.page.getByRole('combobox', {
      name: CLOSE_CLIENT_SELECTORS.reasonLabel,
    })
  }

  get confirmButton(): Locator {
    return this.page.getByRole('button', {
      name: CLOSE_CLIENT_SELECTORS.confirmButton,
    })
  }

  get cancelButton(): Locator {
    return this.page.getByRole('button', {
      name: CLOSE_CLIENT_SELECTORS.cancelButton,
    })
  }

  closureReasonOption(name: string): Locator {
    return this.page.getByRole('option', { name, exact: true })
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(new RegExp(`${this.url}$`))
    await this.waitForVisible(this.closureDateInput, 30000)
  }

  async fillClosureDate(closureDate: string): Promise<void> {
    await fillDateField(this.closureDateInput, closureDate)
  }

  async selectClosureReason(reasonName: string): Promise<void> {
    await selectOption(this.page, this.closureReasonSelect, reasonName)
  }

  async submitClosure({
    closureDate,
    reasonName,
  }: {
    closureDate: string
    reasonName: string
  }): Promise<void> {
    await this.fillClosureDate(closureDate)
    await this.selectClosureReason(reasonName)
    await expect(this.confirmButton).toBeEnabled()
    await this.confirmButton.click()
  }

  async waitForCancelNavigation(): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(`/clients/${this.clientId}(/general)?$`)
    )
  }
}
