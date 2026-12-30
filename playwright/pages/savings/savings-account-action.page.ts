/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import {
  SAVINGS_ACCOUNT_ACTION_SELECTORS,
  SAVINGS_ACCOUNT_NOTE_SELECTORS,
} from '../../config/selectors'
import { ROUTES, appRoutePath } from '../../config/routes'
import { fillDateField } from '../form-helpers'

export type SavingsAccountAction =
  | 'Approve'
  | 'Activate'
  | 'Reject'
  | 'Undo Approval'
  | 'Close'

/**
 * A savings account action form (Approve, Activate, ...). Public methods
 * match the Angular `SavingsAccountActionPage` in `openMF/web-app`.
 */
export class SavingsAccountActionPage extends BasePage {
  readonly url: string

  constructor(
    page: Page,
    private readonly clientId: number,
    private readonly savingsId: number,
    private readonly action: SavingsAccountAction
  ) {
    super(page)
    this.url = ROUTES.savingsAccountAction(clientId, savingsId, action)
  }

  get dateInput(): Locator | null {
    if (this.action === 'Undo Approval') {
      return null
    }
    return this.page.locator(SAVINGS_ACCOUNT_ACTION_SELECTORS.dateInput)
  }

  get noteInput(): Locator {
    return this.page.locator(SAVINGS_ACCOUNT_NOTE_SELECTORS.noteInput)
  }

  /** The Close form names its button differently from the other forms. */
  get confirmButton(): Locator {
    return this.page.getByRole('button', {
      name:
        this.action === 'Close'
          ? SAVINGS_ACCOUNT_ACTION_SELECTORS.closeConfirmButton
          : SAVINGS_ACCOUNT_ACTION_SELECTORS.confirmButton,
    })
  }

  get cancelButton(): Locator {
    return this.page.getByRole('button', {
      name: SAVINGS_ACCOUNT_ACTION_SELECTORS.cancelButton,
    })
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(
        `/clients/${this.clientId}/savings-accounts/${this.savingsId}/actions/`
      )
    )
    await this.waitForVisible(this.confirmButton, 30000)
  }

  async submit(data: { date?: string; note?: string } = {}): Promise<void> {
    const dateInput = this.dateInput
    if (dateInput && data.date) {
      await fillDateField(dateInput, data.date)
    }
    // Not `fillIfVisible`: a note the spec gives must end up in the form.
    if (data.note !== undefined) {
      await this.noteInput.fill(data.note)
    }

    if (this.action === 'Close') {
      // The specs close an account that never earned interest, without
      // posting interest first. The Angular form leaves this check off
      // by default; here it is on, so it is switched off.
      await this.page
        .getByRole('checkbox', {
          name: SAVINGS_ACCOUNT_ACTION_SELECTORS.closeInterestPostedCheckbox,
        })
        .setChecked(false)
    }

    await expect(this.confirmButton).toBeEnabled({ timeout: 15000 })
    await this.confirmButton.click()
    await this.page.waitForURL(
      url => !appRoutePath(url).includes('/actions/'),
      { timeout: 30000 }
    )
  }
}
