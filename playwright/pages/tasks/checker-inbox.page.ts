/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'

import { BasePage } from '../BasePage'
import { ROUTES } from '../../config/routes'
import {
  CHECKER_INBOX_SELECTORS,
  type CheckerDecision,
} from '../../config/selectors'
import { fillDateField, selectOption } from '../form-helpers'
import { CheckerTasksTabs } from './checker-tasks-tabs.page'

/** Filters of the inbox. A filter that is left out is not touched. */
export interface CheckerInboxFilters {
  /** Username of the maker, as shown in the dropdown. */
  maker?: string
  action?: string
  entity?: string
  resourceId?: string
  /** E.g. `'20 November 2026'`. */
  fromDate?: string
  toDate?: string
}

const DECISIONS: CheckerDecision[] = ['approve', 'reject', 'delete']

/**
 * Checker Inbox tab (`/checker-inbox-and-tasks/checker-inbox`): the
 * actions maker-checker holds for approval. The filters apply on Search.
 * Approve, Reject and Delete act on the ticked entries, after a
 * confirmation.
 */
export class CheckerInboxPage extends BasePage {
  readonly url = ROUTES.checkerInbox
  readonly tabs: CheckerTasksTabs

  constructor(page: Page) {
    super(page)
    this.tabs = new CheckerTasksTabs(page)
  }

  /** The page content: filters, messages and the table. */
  get content(): Locator {
    return this.page.getByRole('main')
  }

  get makerDropdown(): Locator {
    return this.dropdown(CHECKER_INBOX_SELECTORS.makerDropdown)
  }

  get actionDropdown(): Locator {
    return this.dropdown(CHECKER_INBOX_SELECTORS.actionDropdown)
  }

  get entityDropdown(): Locator {
    return this.dropdown(CHECKER_INBOX_SELECTORS.entityDropdown)
  }

  get resourceIdInput(): Locator {
    return this.content.getByLabel(CHECKER_INBOX_SELECTORS.resourceIdInput, {
      exact: true,
    })
  }

  get searchButton(): Locator {
    return this.content.getByRole('button', {
      name: CHECKER_INBOX_SELECTORS.searchButton,
      exact: true,
    })
  }

  get resetButton(): Locator {
    return this.content.getByRole('button', {
      name: CHECKER_INBOX_SELECTORS.resetButton,
      exact: true,
    })
  }

  /** Rows of entries. The loading and the empty row are not counted. */
  get entryRows(): Locator {
    return this.content.getByRole('row').filter({
      has: this.page.getByRole('checkbox', {
        name: CHECKER_INBOX_SELECTORS.anyEntryCheckbox,
      }),
    })
  }

  entryCheckbox(id: number): Locator {
    return this.content.getByRole('checkbox', {
      name: CHECKER_INBOX_SELECTORS.entryCheckbox(id),
      exact: true,
    })
  }

  get selectAllCheckbox(): Locator {
    return this.content.getByRole('checkbox', {
      name: CHECKER_INBOX_SELECTORS.selectAllCheckbox,
      exact: true,
    })
  }

  /** The line above the table that counts the selection. */
  get selectionSummary(): Locator {
    return this.content.locator(CHECKER_INBOX_SELECTORS.selectionSummary)
  }

  /** The error of a search or a load that failed. */
  get errorMessage(): Locator {
    return this.content.locator(CHECKER_INBOX_SELECTORS.errorMessage)
  }

  /** The outcome of the last approve, reject or delete. */
  get result(): Locator {
    return this.content.getByRole(CHECKER_INBOX_SELECTORS.resultRole)
  }

  /** The Approve, Reject or Delete button above the table. */
  decisionButton(decision: CheckerDecision): Locator {
    return this.content.getByRole('button', {
      name: CHECKER_INBOX_SELECTORS.decisionButtons[decision],
      exact: true,
    })
  }

  get confirmDialog(): Locator {
    return this.page.getByRole(CHECKER_INBOX_SELECTORS.confirmDialogRole)
  }

  /** The confirm button of the dialog, before it is pressed. */
  confirmButton(decision: CheckerDecision): Locator {
    return this.confirmDialog.getByRole('button', {
      name: CHECKER_INBOX_SELECTORS.decisionButtons[decision],
      exact: true,
    })
  }

  /** The confirm button of the dialog while the requests are running. */
  inProgressButton(decision: CheckerDecision): Locator {
    return this.confirmDialog.getByRole('button', {
      name: CHECKER_INBOX_SELECTORS.decisionInProgressButtons[decision],
      exact: true,
    })
  }

  get cancelButton(): Locator {
    return this.confirmDialog.getByRole('button', {
      name: CHECKER_INBOX_SELECTORS.cancelButton,
      exact: true,
    })
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(
      /\/checker-inbox-and-tasks\/checker-inbox$/
    )
    await this.tabs.waitForActive('checkerInbox')
    await this.waitForVisible(this.searchButton, 30000)
  }

  /** Sets the given filters. They apply on `search()`. */
  async setFilters(filters: CheckerInboxFilters): Promise<void> {
    const dropdowns: [Locator, string | undefined][] = [
      [this.makerDropdown, filters.maker],
      [this.actionDropdown, filters.action],
      [this.entityDropdown, filters.entity],
    ]
    for (const [dropdown, option] of dropdowns) {
      if (option !== undefined) {
        await selectOption(this.page, dropdown, option)
      }
    }
    if (filters.resourceId !== undefined) {
      await this.resourceIdInput.fill(filters.resourceId)
    }
    const dates: [string, string | undefined][] = [
      [CHECKER_INBOX_SELECTORS.fromDateInput, filters.fromDate],
      [CHECKER_INBOX_SELECTORS.toDateInput, filters.toDate],
    ]
    for (const [label, date] of dates) {
      if (date !== undefined) {
        await fillDateField(
          this.content.getByLabel(label, { exact: true }),
          date
        )
      }
    }
  }

  /** Reads the inbox again with the filters as they are set. */
  async search(): Promise<void> {
    await this.searchButton.click()
  }

  /** Sets the given filters and applies them. */
  async filterBy(filters: CheckerInboxFilters): Promise<void> {
    await this.setFilters(filters)
    await this.search()
  }

  async reset(): Promise<void> {
    await this.resetButton.click()
  }

  /** Presses a decision button and waits for its confirmation. */
  async decide(decision: CheckerDecision): Promise<void> {
    await this.decisionButton(decision).click()
    await expect(this.confirmButton(decision)).toBeVisible()
  }

  /** Confirms the open dialog. */
  async confirm(decision: CheckerDecision): Promise<void> {
    await this.confirmButton(decision).click()
  }

  async cancel(): Promise<void> {
    await this.cancelButton.click()
    await expect(this.confirmDialog).toBeHidden()
  }

  /** Approve, Reject and Delete are there and cannot be pressed. */
  async expectDecisionsDisabled(): Promise<void> {
    for (const decision of DECISIONS) {
      await expect(this.decisionButton(decision)).toBeDisabled()
    }
  }

  async expectDecisionsEnabled(): Promise<void> {
    for (const decision of DECISIONS) {
      await expect(this.decisionButton(decision)).toBeEnabled()
    }
  }

  /**
   * While a confirmation is open the page behind it is out of reach, so
   * a second decision cannot start. The buttons are not disabled then:
   * the modal dialog hides the page from clicks and from the
   * accessibility tree.
   */
  async expectDecisionsOutOfReach(): Promise<void> {
    await expect(this.confirmDialog).toBeVisible()
    for (const decision of DECISIONS) {
      await expect(this.decisionButton(decision)).toHaveCount(0)
    }
  }

  private dropdown(label: string): Locator {
    return this.content.getByRole('combobox', { name: label, exact: true })
  }

  /** Whether the page is wider than the window, so it scrolls sideways. */
  async hasHorizontalOverflow(): Promise<boolean> {
    return this.page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    )
  }
}
