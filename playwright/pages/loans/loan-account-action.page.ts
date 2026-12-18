/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { LOAN_ACCOUNT_ACTION_SELECTORS } from '../../config/selectors'
import { ROUTES, appRoutePath } from '../../config/routes'
import { fillDateField, fillIfVisible } from '../form-helpers'

export type LoanAccountAction =
  | 'Approve'
  | 'Disburse'
  | 'Reject'
  | 'Undo Approval'
  | 'Undo Disbursal'

/**
 * A loan action form (Approve, Disburse, ...). Public methods match the
 * Angular `LoanAccountActionPage` in `openMF/web-app`.
 */
export class LoanAccountActionPage extends BasePage {
  readonly url: string

  constructor(
    page: Page,
    private readonly clientId: number,
    private readonly loanId: number,
    private readonly action: LoanAccountAction
  ) {
    super(page)
    this.url = ROUTES.loanAccountAction(clientId, loanId, action)
  }

  /**
   * The input in the form row with this label. Read-only inputs (the
   * currency code next to an amount) are left out.
   */
  private field(label: string): Locator {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return this.page
      .locator(LOAN_ACCOUNT_ACTION_SELECTORS.formRow)
      .filter({
        has: this.page
          .locator('label')
          .filter({ hasText: new RegExp(`^\\s*${escaped}\\s*\\*?\\s*$`, 'i') }),
      })
      .locator('input:not([readonly])')
      .first()
  }

  get dateInput(): Locator | null {
    switch (this.action) {
      case 'Approve':
        return this.field(LOAN_ACCOUNT_ACTION_SELECTORS.approvedOnLabel)
      case 'Disburse':
        return this.field(LOAN_ACCOUNT_ACTION_SELECTORS.disbursedOnLabel)
      case 'Reject':
        return this.field(LOAN_ACCOUNT_ACTION_SELECTORS.rejectedOnLabel)
      default:
        return null
    }
  }

  get expectedDisbursementDateInput(): Locator {
    return this.field(LOAN_ACCOUNT_ACTION_SELECTORS.expectedDisbursementLabel)
  }

  get amountInput(): Locator {
    return this.field(LOAN_ACCOUNT_ACTION_SELECTORS.amountLabel)
  }

  get noteInput(): Locator {
    return this.field(LOAN_ACCOUNT_ACTION_SELECTORS.noteLabel)
  }

  get submitButton(): Locator {
    return this.page.getByRole('button', {
      name: LOAN_ACCOUNT_ACTION_SELECTORS.submitButton,
    })
  }

  get cancelButton(): Locator {
    return this.page.getByRole('button', {
      name: LOAN_ACCOUNT_ACTION_SELECTORS.cancelButton,
    })
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(
        `/clients/${this.clientId}/loans-accounts/${this.loanId}/actions/`
      )
    )
    await this.waitForVisible(this.submitButton, 30000)
  }

  async submit(
    data: {
      date?: string
      expectedDisbursementDate?: string
      amount?: string
      note?: string
    } = {}
  ): Promise<void> {
    const dateInput = this.dateInput
    if (dateInput && data.date) {
      await fillDateField(dateInput, data.date)
    }
    if (
      data.expectedDisbursementDate &&
      (await this.expectedDisbursementDateInput.isVisible())
    ) {
      await fillDateField(
        this.expectedDisbursementDateInput,
        data.expectedDisbursementDate
      )
    }
    if (data.amount && (await this.amountInput.isVisible())) {
      await this.amountInput.fill(data.amount)
      await this.amountInput.blur()
    }
    await fillIfVisible(this.noteInput, data.note)

    await expect(this.submitButton).toBeEnabled({ timeout: 15000 })
    await this.submitButton.click()
    await this.page.waitForURL(
      url => !appRoutePath(url).includes('/actions/'),
      { timeout: 30000 }
    )
  }
}
