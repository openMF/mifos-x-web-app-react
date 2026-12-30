/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator } from '@playwright/test'

import { BasePage } from '../BasePage'
import { ROUTES, appRoutePath } from '../../config/routes'
import { CREATE_OFFICE_SELECTORS } from '../../config/selectors'
import { fillDateField, selectOption } from '../form-helpers'

/** Values of the create office form. */
export interface OfficeFormData {
  name: string
  /** Name of the parent office as shown in the dropdown. */
  parentOffice: string
  /** Opening date, e.g. `'02 January 2024'`. */
  openedOn: string
  externalId: string
}

/**
 * Create office form (`/organization/offices/create`). Public methods
 * match the Angular `CreateOfficePage` in `openMF/web-app`.
 */
export class CreateOfficePage extends BasePage {
  readonly url = ROUTES.officeCreate

  get nameInput(): Locator {
    return this.page.locator(CREATE_OFFICE_SELECTORS.nameInput)
  }

  get parentOfficeDropdown(): Locator {
    return this.page.getByRole('combobox', {
      name: CREATE_OFFICE_SELECTORS.parentOfficeDropdown,
    })
  }

  get openedOnInput(): Locator {
    return this.page.locator(CREATE_OFFICE_SELECTORS.openedOnInput)
  }

  get externalIdInput(): Locator {
    return this.page.locator(CREATE_OFFICE_SELECTORS.externalIdInput)
  }

  get submitButton(): Locator {
    return this.page.getByRole('button', {
      name: CREATE_OFFICE_SELECTORS.submitButton,
    })
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(/\/organization\/offices\/create/)
    await this.waitForVisible(this.nameInput, 30000)
  }

  async fill(data: OfficeFormData): Promise<void> {
    await this.nameInput.fill(data.name)
    await selectOption(this.page, this.parentOfficeDropdown, data.parentOffice)
    await fillDateField(this.openedOnInput, data.openedOn)
    await this.externalIdInput.fill(data.externalId)
  }

  /**
   * Submits the form and waits until the app has left it. The app
   * reports the result in a browser alert, which Playwright closes.
   */
  async submit(): Promise<void> {
    await expect(this.submitButton).toBeEnabled()
    await this.submitButton.click()
    await this.page.waitForURL(
      url => !appRoutePath(url).endsWith('/offices/create'),
      { timeout: 30000 }
    )
  }
}
