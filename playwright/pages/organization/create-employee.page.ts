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
import { CREATE_EMPLOYEE_SELECTORS } from '../../config/selectors'
import { selectOption, toIsoDate } from '../form-helpers'

/** Values of the create employee form. */
export interface EmployeeFormData {
  /** Name of the office as shown in the dropdown. */
  office: string
  firstname: string
  lastname: string
  isLoanOfficer: boolean
  mobileNumber: string
  /** Joining date, e.g. `'03 January 2024'`. */
  joiningDate: string
}

/**
 * Create employee form (`/organization/employees/create`). Public
 * methods match the Angular `CreateEmployeePage` in `openMF/web-app`.
 */
export class CreateEmployeePage extends BasePage {
  readonly url = ROUTES.employeeCreate

  get officeDropdown(): Locator {
    return this.page.getByRole('combobox', {
      name: CREATE_EMPLOYEE_SELECTORS.officeDropdown,
    })
  }

  get firstnameInput(): Locator {
    return this.page.locator(CREATE_EMPLOYEE_SELECTORS.firstnameInput)
  }

  get lastnameInput(): Locator {
    return this.page.locator(CREATE_EMPLOYEE_SELECTORS.lastnameInput)
  }

  get loanOfficerCheckbox(): Locator {
    return this.page.locator(CREATE_EMPLOYEE_SELECTORS.loanOfficerCheckbox)
  }

  get mobileNumberInput(): Locator {
    return this.page.locator(CREATE_EMPLOYEE_SELECTORS.mobileNumberInput)
  }

  /** The joining date is a button that opens a calendar, not an input. */
  get joiningDateInput(): Locator {
    return this.page.locator(CREATE_EMPLOYEE_SELECTORS.joiningDateButton)
  }

  get submitButton(): Locator {
    return this.page.getByRole('button', {
      name: CREATE_EMPLOYEE_SELECTORS.submitButton,
    })
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(/\/organization\/employees\/create/)
    await this.waitForVisible(this.firstnameInput, 30000)
  }

  async fill(data: EmployeeFormData): Promise<void> {
    await selectOption(this.page, this.officeDropdown, data.office)
    await this.firstnameInput.fill(data.firstname)
    await this.lastnameInput.fill(data.lastname)
    await this.loanOfficerCheckbox.setChecked(data.isLoanOfficer)
    await this.mobileNumberInput.fill(data.mobileNumber)
    await this.pickJoiningDate(data.joiningDate)
  }

  async submit(): Promise<void> {
    await expect(this.submitButton).toBeEnabled()
    await this.submitButton.click()
    await this.page.waitForURL(
      url => !appRoutePath(url).endsWith('/employees/create'),
      { timeout: 30000 }
    )
  }

  /**
   * Picks the joining date in the calendar. The calendar opens on the
   * current month and can only be moved one month at a time.
   */
  private async pickJoiningDate(date: string): Promise<void> {
    const isoDate = toIsoDate(date)
    const [year, month] = isoDate.split('-').map(Number)
    const today = new Date()
    const monthsAhead =
      (year - today.getFullYear()) * 12 + (month - 1 - today.getMonth())
    const stepButton = this.page.getByRole('button', {
      name:
        monthsAhead < 0
          ? CREATE_EMPLOYEE_SELECTORS.calendarPreviousMonth
          : CREATE_EMPLOYEE_SELECTORS.calendarNextMonth,
    })

    await this.joiningDateInput.click()
    for (let step = 0; step < Math.abs(monthsAhead); step++) {
      await stepButton.click()
    }
    await this.page
      .locator(CREATE_EMPLOYEE_SELECTORS.calendarDay(isoDate))
      .click()
    // The calendar stays open after a pick.
    await this.page.keyboard.press('Escape')
  }
}
