/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import {
  AUDIT_TRAIL_ENTRY_SELECTORS,
  type AuditTrailEntryField,
} from '../../config/selectors'
import { ROUTES } from '../../config/routes'

/**
 * System > Audit Trails > one entry: the fields of the entry and the
 * command it stored, as a tree or as the stored text.
 *
 * React only. The Angular app shows an entry in a card of its audit
 * workspace, which its spec drives without a page object.
 */
export class AuditTrailEntryPage extends BasePage {
  readonly url: string

  constructor(
    page: Page,
    private readonly id: number
  ) {
    super(page)
    this.url = ROUTES.auditTrailEntry(id)
  }

  get heading(): Locator {
    return this.page.getByRole('heading', {
      level: 1,
      name: AUDIT_TRAIL_ENTRY_SELECTORS.heading(this.id),
      exact: true,
    })
  }

  get backButton(): Locator {
    return this.page.getByRole('main').getByRole('button', {
      name: AUDIT_TRAIL_ENTRY_SELECTORS.backButton,
      exact: true,
    })
  }

  /** The labels of the fields shown, in order. A field without a value is not shown. */
  get fieldLabels(): Locator {
    return this.page
      .locator(AUDIT_TRAIL_ENTRY_SELECTORS.fieldRow)
      .getByRole('term')
  }

  /** The labels the page gives these fields, in the order given. */
  labelsOf(fields: AuditTrailEntryField[]): string[] {
    return fields.map(field => AUDIT_TRAIL_ENTRY_SELECTORS.fieldLabels[field])
  }

  /** The value of a field, e.g. of `madeBy`. */
  field(field: AuditTrailEntryField): Locator {
    return this.page
      .locator(AUDIT_TRAIL_ENTRY_SELECTORS.fieldRow)
      .filter({
        has: this.page
          .getByRole('term')
          .getByText(AUDIT_TRAIL_ENTRY_SELECTORS.fieldLabels[field], {
            exact: true,
          }),
      })
      .locator(AUDIT_TRAIL_ENTRY_SELECTORS.fieldValue)
  }

  /** The box with the stored command. */
  get command(): Locator {
    return this.page.locator(AUDIT_TRAIL_ENTRY_SELECTORS.commandSection)
  }

  /** Bold elements in the command box. Stored values are shown as text. */
  get commandBoldMarkup(): Locator {
    return this.command.locator(AUDIT_TRAIL_ENTRY_SELECTORS.boldMarkup)
  }

  /** Waits until the entry has arrived and its fields are shown. */
  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(new RegExp(`${this.url}$`))
    await this.waitForVisible(this.heading, 30000)
    await expect(
      this.page
        .getByRole('main')
        .getByText(AUDIT_TRAIL_ENTRY_SELECTORS.loadingText, { exact: true })
    ).toBeHidden()
  }

  /** Shows the command as the stored text instead of the tree. */
  async showCommandAsStoredText(): Promise<void> {
    const raw = this.command.getByRole('radio', {
      name: AUDIT_TRAIL_ENTRY_SELECTORS.commandRawMode,
      exact: true,
    })
    await raw.click()
    await expect(raw).toBeChecked()
  }

  /** Goes back to the list of entries. */
  async back(): Promise<void> {
    await this.backButton.click()
  }

  /** Whether the page is wider than the window, so it scrolls sideways. */
  async hasHorizontalOverflow(): Promise<boolean> {
    return this.page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    )
  }
}
