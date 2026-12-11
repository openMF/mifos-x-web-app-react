/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { SAVINGS_TRANSACTION_SELECTORS } from '../../config/selectors'
import { ROUTES, appRoutePath } from '../../config/routes'
import {
  fillDateField,
  fillIfVisible,
  selectFirstOption,
  selectOption,
} from '../form-helpers'

export type SavingsTransactionType = 'Deposit' | 'Withdrawal'

/**
 * The deposit and withdrawal form. Public methods match the Angular
 * `SavingsTransactionPage` in `openMF/web-app`. This app has one form
 * and one Submit; the Angular app has a confirmation step after it.
 */
export class SavingsTransactionPage extends BasePage {
  readonly url: string

  constructor(
    page: Page,
    private readonly clientId: number,
    private readonly savingsId: number,
    private readonly type: SavingsTransactionType
  ) {
    super(page)
    this.url = ROUTES.savingsAccountAction(clientId, savingsId, type)
  }

  get transactionDateInput(): Locator {
    return this.page.locator(SAVINGS_TRANSACTION_SELECTORS.transactionDateInput)
  }

  get transactionAmountInput(): Locator {
    return this.page
      .locator(SAVINGS_TRANSACTION_SELECTORS.transactionAmountInput)
      .first()
  }

  get paymentTypeDropdown(): Locator {
    return this.page.locator(SAVINGS_TRANSACTION_SELECTORS.paymentTypeDropdown)
  }

  get noteInput(): Locator {
    return this.page.locator(SAVINGS_TRANSACTION_SELECTORS.noteInput)
  }

  get submitButton(): Locator {
    return this.page.getByRole('button', {
      name: SAVINGS_TRANSACTION_SELECTORS.submitButton,
    })
  }

  /** `clients` or `groups`: see `SavingsAccountViewPage.waitForLoad`. */
  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(
        `/(clients|groups)/${this.clientId}/savings-accounts/${this.savingsId}/actions/${this.type}`
      )
    )
    await this.waitForVisible(this.transactionDateInput, 30000)
  }

  async fillTransactionDetails(data: {
    date: string
    amount: string
    paymentType?: string
    note?: string
  }): Promise<void> {
    await fillDateField(this.transactionDateInput, data.date)
    await this.transactionAmountInput.fill(data.amount)
    await this.transactionAmountInput.blur()
    if (data.paymentType) {
      await selectOption(this.page, this.paymentTypeDropdown, data.paymentType)
    } else {
      await this.selectFirstPaymentType()
    }
    await fillIfVisible(this.noteInput, data.note)
  }

  async selectFirstPaymentType(): Promise<void> {
    await selectFirstOption(this.page, this.paymentTypeDropdown)
  }

  async submitTransaction(data: {
    date: string
    amount: string
    paymentType?: string
    note?: string
  }): Promise<void> {
    await this.fillTransactionDetails(data)
    await expect(this.submitButton).toBeEnabled({ timeout: 15000 })
    await this.submitButton.click()
    await this.page.waitForURL(
      url => !appRoutePath(url).includes('/actions/'),
      { timeout: 30000 }
    )
  }
}
