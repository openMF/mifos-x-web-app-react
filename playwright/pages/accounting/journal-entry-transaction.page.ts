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
import { JOURNAL_ENTRY_TRANSACTION_SELECTORS } from '../../config/selectors'

/**
 * Journal entries of one transaction
 * (`/accounting/journal-entries/transactions/view/:transactionId`).
 *
 * Same methods as the page object of the same name in `openMF/web-app`.
 * This app has no link from a loan or savings transaction to this page
 * yet, so it is opened by its address.
 */
export class JournalEntryTransactionPage extends BasePage {
  readonly url: string

  /**
   * @param ledgerTransactionId - Ledger id of the transaction, `L<id>`
   *   for a loan transaction and `S<id>` for a savings one.
   */
  constructor(
    page: Page,
    private readonly ledgerTransactionId: string
  ) {
    super(page)
    this.url = ROUTES.journalEntryTransaction(ledgerTransactionId)
  }

  /**
   * Page heading, which is the transaction id. Looked up inside the main
   * area, because the sidebar has a level-one heading of its own.
   */
  get transactionId(): Locator {
    return this.page.getByRole('main').getByRole('heading', {
      level: JOURNAL_ENTRY_TRANSACTION_SELECTORS.transactionIdHeadingLevel,
    })
  }

  /** Every posting of the transaction. */
  get entryRows(): Locator {
    return this.page.locator(JOURNAL_ENTRY_TRANSACTION_SELECTORS.entryRow)
  }

  /** Postings on the debit side. */
  get debitRows(): Locator {
    return this.page.locator(JOURNAL_ENTRY_TRANSACTION_SELECTORS.debitRow)
  }

  /** Postings on the credit side. */
  get creditRows(): Locator {
    return this.page.locator(JOURNAL_ENTRY_TRANSACTION_SELECTORS.creditRow)
  }

  /** Waits until the entries of this transaction are shown. */
  async waitForLoad(): Promise<void> {
    await expect(this.transactionId).toHaveText(this.ledgerTransactionId, {
      timeout: 30000,
    })
    await this.waitForVisible(this.entryRows.first(), 15000)
  }
}
