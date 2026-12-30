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
import { CREATE_GL_ACCOUNT_SELECTORS } from '../../config/selectors'
import { selectOption } from '../form-helpers'

/** Values of the required fields of the create GL account form. */
export interface GlAccountFormData {
  /** Account type as shown in the dropdown, e.g. `'ASSET'`. */
  type: string
  name: string
  /** Account usage as shown in the dropdown, e.g. `'DETAIL'`. */
  usage: string
  glCode: string
}

/**
 * Create GL account form
 * (`/accounting/chart-of-accounts/gl-accounts/create`).
 *
 * Same methods as the page object of the same name in `openMF/web-app`.
 * This app reports the result in a browser alert and then goes back to
 * the chart of accounts. Playwright closes the alert by itself.
 */
export class CreateGlAccountPage extends BasePage {
  readonly url = ROUTES.glAccountCreate

  get typeDropdown(): Locator {
    return this.page.getByRole('combobox', {
      name: CREATE_GL_ACCOUNT_SELECTORS.typeDropdown,
    })
  }

  get nameInput(): Locator {
    return this.page.getByPlaceholder(CREATE_GL_ACCOUNT_SELECTORS.nameInput)
  }

  get usageDropdown(): Locator {
    return this.page.getByRole('combobox', {
      name: CREATE_GL_ACCOUNT_SELECTORS.usageDropdown,
    })
  }

  get glCodeInput(): Locator {
    return this.page.getByPlaceholder(CREATE_GL_ACCOUNT_SELECTORS.glCodeInput)
  }

  get submitButton(): Locator {
    return this.page.getByRole('button', {
      name: CREATE_GL_ACCOUNT_SELECTORS.submitButton,
    })
  }

  /** Waits until the form is loaded and interactive. */
  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(
      /\/accounting\/chart-of-accounts\/gl-accounts\/create/
    )
    await this.waitForVisible(this.nameInput, 30000)
  }

  /** Fills the required fields. */
  async fill(data: GlAccountFormData): Promise<void> {
    await selectOption(this.page, this.typeDropdown, data.type)
    await this.nameInput.fill(data.name)
    await selectOption(this.page, this.usageDropdown, data.usage)
    await this.glCodeInput.fill(data.glCode)
  }

  /** Submits the form and waits until the app has left it. */
  async submit(): Promise<void> {
    await this.submitButton.click()
    await this.page.waitForURL(
      url => !appRoutePath(url).endsWith('/gl-accounts/create'),
      { timeout: 30000 }
    )
  }
}
