/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator } from '@playwright/test'

import { BasePage } from '../BasePage'
import { ROUTES } from '../../config/routes'
import { EMPLOYEES_LIST_SELECTORS } from '../../config/selectors'

/**
 * Manage employees (`/organization/employees`). Public methods match
 * the Angular `EmployeesListPage` in `openMF/web-app`.
 */
export class EmployeesListPage extends BasePage {
  readonly url = ROUTES.employees

  get createEmployeeButton(): Locator {
    return this.page.getByRole('button', {
      name: EMPLOYEES_LIST_SELECTORS.createEmployeeButton,
    })
  }

  get filterInput(): Locator {
    return this.page.getByPlaceholder(EMPLOYEES_LIST_SELECTORS.filterInput)
  }

  /** The row of the employee with the given first name. */
  employeeRow(firstname: string): Locator {
    return this.page.getByRole('row').filter({ hasText: firstname })
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(/\/organization\/employees$/)
    await this.waitForVisible(this.createEmployeeButton, 30000)
    await this.waitForVisible(this.filterInput, 15000)
  }

  async search(text: string): Promise<void> {
    await this.filterInput.fill(text)
  }

  async openCreateForm(): Promise<void> {
    await this.createEmployeeButton.click()
  }
}
