/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'

import { BasePage } from '../BasePage'
import type {
  ApprovalTabSelectors,
  CheckerTasksTab,
} from '../../config/selectors'
import { CheckerTasksTabs } from './checker-tasks-tabs.page'

/**
 * What the Client Approval and Loan Approval tabs have in common: the
 * pending records in one table per office, a filter by name, a checkbox
 * per row, and one Approve button that sends the ticked rows as one
 * batch after a confirmation.
 */
export abstract class ApprovalTabPage extends BasePage {
  readonly tabs: CheckerTasksTabs

  protected constructor(
    page: Page,
    private readonly tab: CheckerTasksTab,
    private readonly selectors: ApprovalTabSelectors
  ) {
    super(page)
    this.tabs = new CheckerTasksTabs(page)
  }

  get content(): Locator {
    return this.page.getByRole('main')
  }

  get nameFilter(): Locator {
    return this.content.getByPlaceholder(this.selectors.nameFilter)
  }

  /** The Approve button above the tables. */
  get approveButton(): Locator {
    return this.content.getByRole('button', {
      name: this.selectors.approveButton,
      exact: true,
    })
  }

  /** The rows of every office that pass the filter. */
  get rows(): Locator {
    return this.content.locator(this.selectors.row)
  }

  /** The row with this account number. */
  row(accountNo: string): Locator {
    return this.rows.filter({
      has: this.page.getByRole('cell', { name: accountNo, exact: true }),
    })
  }

  checkbox(accountNo: string): Locator {
    return this.row(accountNo).getByRole('checkbox')
  }

  /** The heading above the table of one office. */
  officeHeading(officeName: string): Locator {
    return this.content.getByRole('heading', {
      level: this.selectors.officeHeadingLevel,
      name: officeName,
      exact: true,
    })
  }

  get successMessage(): Locator {
    return this.content.getByRole(this.selectors.successRole)
  }

  /** A list that did not load, or a batch that failed. */
  get errorMessage(): Locator {
    return this.content.getByRole(this.selectors.errorRole)
  }

  get retryButton(): Locator {
    return this.errorMessage.getByRole('button', {
      name: this.selectors.retryButton,
      exact: true,
    })
  }

  /** The line shown when nothing is pending. */
  get emptyMessage(): Locator {
    return this.content.getByText(this.selectors.emptyMessage, { exact: true })
  }

  get confirmDialog(): Locator {
    return this.page.getByRole(this.selectors.confirmDialogRole)
  }

  /** The confirm button of the dialog, before it is pressed. */
  get confirmButton(): Locator {
    return this.confirmDialog.getByRole('button', {
      name: this.selectors.approveButton,
      exact: true,
    })
  }

  /** The confirm button of the dialog while the batch is running. */
  get inProgressButton(): Locator {
    return this.confirmDialog.getByRole('button', {
      name: this.selectors.approveInProgressButton,
      exact: true,
    })
  }

  get cancelButton(): Locator {
    return this.confirmDialog.getByRole('button', {
      name: this.selectors.cancelButton,
      exact: true,
    })
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(new RegExp(`${this.url}$`))
    await this.tabs.waitForActive(this.tab)
  }

  /** Ticks the rows with these account numbers. */
  async select(accountNos: string[]): Promise<void> {
    for (const accountNo of accountNos) {
      await this.checkbox(accountNo).check()
    }
  }

  async filterByName(name: string): Promise<void> {
    await this.nameFilter.fill(name)
  }

  /** Presses Approve and waits for the confirmation. */
  async openConfirmation(): Promise<void> {
    await this.approveButton.click()
    await expect(this.confirmButton).toBeVisible()
  }

  /** Confirms the open dialog, which sends the batch. */
  async confirm(): Promise<void> {
    await this.confirmButton.click()
  }

  async cancel(): Promise<void> {
    await this.cancelButton.click()
    await expect(this.confirmDialog).toBeHidden()
  }

  /** Loads the list again after it failed. */
  async retry(): Promise<void> {
    await this.retryButton.click()
  }
}
