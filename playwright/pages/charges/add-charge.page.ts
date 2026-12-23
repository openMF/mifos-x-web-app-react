/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { ADD_CHARGE_SELECTORS } from '../../config/selectors'
import { ROUTES, appRoutePath } from '../../config/routes'
import { selectOption, fillDateField } from '../form-helpers'

/**
 * The add client charge form. Public methods match the Angular
 * `AddChargePage` in `openMF/web-app`.
 *
 * The form is one select until a charge is chosen. Then it shows the
 * amount, the charge calculation and charge time type of that charge as
 * disabled inputs, and the due date. It has no field for a due month
 * and day or for an interval: Fineract takes client charges with a
 * specified due date only.
 */
export class AddChargePage extends BasePage {
  readonly url: string

  constructor(
    page: Page,
    private readonly clientId: number
  ) {
    super(page)
    this.url = ROUTES.clientAction(clientId, 'Add Charge')
  }

  private get form(): Locator {
    return this.page.getByRole('main').locator('form')
  }

  /** The charge select. The only field until a charge is chosen. */
  get chargeDropdown(): Locator {
    return this.form.getByRole('combobox', {
      name: ADD_CHARGE_SELECTORS.chargeDropdown,
      exact: true,
    })
  }

  get amountInput(): Locator {
    return this.form.getByLabel(ADD_CHARGE_SELECTORS.amountInput, {
      exact: true,
    })
  }

  /** A disabled input here, not a select. The name is the Angular one. */
  get chargeCalculationTypeDropdown(): Locator {
    return this.form.getByLabel(
      ADD_CHARGE_SELECTORS.chargeCalculationTypeInput,
      { exact: true }
    )
  }

  /** A disabled input here, not a select. The name is the Angular one. */
  get chargeTimeTypeDropdown(): Locator {
    return this.form.getByLabel(ADD_CHARGE_SELECTORS.chargeTimeTypeInput, {
      exact: true,
    })
  }

  get dueDateInput(): Locator {
    return this.form.getByLabel(ADD_CHARGE_SELECTORS.dueDateInput, {
      exact: true,
    })
  }

  /**
   * Not a field of this form. The locator stands for any input of the
   * form besides its four, so "hidden" means the form shows no other
   * field. See `ADD_CHARGE_SELECTORS`.
   */
  get feeOnMonthDayInput(): Locator {
    return this.page.locator(ADD_CHARGE_SELECTORS.feeOnMonthDayInput)
  }

  /** Not a field of this form. The same locator as `feeOnMonthDayInput`. */
  get feeIntervalInput(): Locator {
    return this.page.locator(ADD_CHARGE_SELECTORS.feeIntervalInput)
  }

  get submitButton(): Locator {
    return this.form.getByRole('button', {
      name: ADD_CHARGE_SELECTORS.submitButton,
      exact: true,
    })
  }

  get cancelButton(): Locator {
    return this.form.getByRole('button', {
      name: ADD_CHARGE_SELECTORS.cancelButton,
      exact: true,
    })
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(`/clients/${this.clientId}/actions/`)
    )
    await this.waitForVisible(this.chargeDropdown, 30000)
  }

  /**
   * Picks a charge and waits for the fields that follow. An option
   * reads "<name> (<currency>)", so the name is matched as a part of it.
   */
  async selectCharge(chargeName: string): Promise<void> {
    const option = this.page
      .getByRole('option')
      .filter({ hasText: chargeName })
      .first()
    // The select is disabled until the charges are loaded.
    await expect(this.chargeDropdown).toBeEnabled({ timeout: 30000 })
    await this.chargeDropdown.click()
    await option.waitFor({ state: 'visible', timeout: 15000 })
    await option.click()
    await this.waitForVisible(this.amountInput, 30000)
  }

  /**
   * Fills the date fields the form shows. Here that is the due date:
   * the form has no field to put a due month and day or an interval in.
   */
  async fillDates(data: {
    dueDate?: string
    feeOnMonthDay?: string
    feeInterval?: string
  }): Promise<void> {
    if (data.feeOnMonthDay !== undefined || data.feeInterval !== undefined) {
      throw new Error(
        'AddChargePage.fillDates: this form has no field for a due month ' +
          'and day or for an interval, it takes a due date only.'
      )
    }
    if (data.dueDate && (await this.dueDateInput.isVisible())) {
      await fillDateField(this.dueDateInput, data.dueDate)
    }
  }

  /** Picks a charge, fills the form, submits and waits to leave it. */
  async submitCharge(data: {
    chargeName: string
    amount?: string
    dueDate?: string
    feeOnMonthDay?: string
    feeInterval?: string
  }): Promise<void> {
    await this.selectCharge(data.chargeName)

    if (data.amount) {
      await this.amountInput.fill(data.amount)
      await this.amountInput.blur()
    }

    await this.fillDates(data)

    await expect(this.submitButton).toBeEnabled({ timeout: 15000 })
    await this.submitButton.click()

    await this.page.waitForURL(
      url => !appRoutePath(url).includes('/actions/'),
      { timeout: 30000 }
    )
  }

  /** The charge time type of the chosen charge. */
  async getChargeTimeTypeText(): Promise<string> {
    return (await this.chargeTimeTypeDropdown.inputValue()).trim()
  }

  /** The charge calculation type of the chosen charge. */
  async getChargeCalculationTypeText(): Promise<string> {
    return (await this.chargeCalculationTypeDropdown.inputValue()).trim()
  }

  async selectDropdownOption(
    dropdown: Locator,
    optionName: string
  ): Promise<void> {
    await selectOption(this.page, dropdown, optionName)
  }
}
