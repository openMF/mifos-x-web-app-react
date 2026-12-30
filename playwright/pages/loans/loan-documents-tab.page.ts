/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { ENTITY_DOCUMENTS_SELECTORS } from '../../config/selectors'
import { ROUTES } from '../../config/routes'

/** A file for the upload form, as `setInputFiles` takes it. */
export interface DocumentFile {
  name: string
  mimeType: string
  buffer: Buffer
}

/**
 * The Loan Documents tab of a loan account: a table of documents with
 * Add, Preview, Download and Delete.
 *
 * React only. The Angular app has a documents workspace instead, which
 * its spec drives without a page object. The loan account view is routed
 * only under a group, so the tab is opened as a group loan.
 */
export class LoanDocumentsTabPage extends BasePage {
  readonly url: string

  constructor(page: Page, groupId: number, loanId: number) {
    super(page)
    this.url = ROUTES.groupLoanDocuments(groupId, loanId)
  }

  get heading(): Locator {
    return this.page.getByRole('main').getByRole('heading', {
      name: ENTITY_DOCUMENTS_SELECTORS.heading,
      exact: true,
    })
  }

  get addButton(): Locator {
    return this.page.getByRole('main').getByRole('button', {
      name: ENTITY_DOCUMENTS_SELECTORS.addButton,
      exact: true,
    })
  }

  /** The rows that are documents. */
  get documentRows(): Locator {
    return this.page.locator(ENTITY_DOCUMENTS_SELECTORS.documentRow)
  }

  /** The row of the document with exactly this name. */
  rowByName(name: string): Locator {
    return this.documentRows.filter({
      has: this.page.getByRole('cell', { name, exact: true }),
    })
  }

  /** The text of the browser confirm that Delete opens. */
  readonly confirmDeleteMessage =
    ENTITY_DOCUMENTS_SELECTORS.confirmDeleteMessage

  get previewDialog(): Locator {
    return this.page.getByRole('dialog')
  }

  /** The PDF viewer in the preview dialog. */
  get previewPdf(): Locator {
    return this.previewDialog.locator(ENTITY_DOCUMENTS_SELECTORS.previewPdf)
  }

  async waitForLoad(): Promise<void> {
    await this.waitForVisible(this.heading, 30000)
    await expect(
      this.page.getByRole('cell', {
        name: ENTITY_DOCUMENTS_SELECTORS.loadingText,
        exact: true,
      })
    ).toBeHidden()
  }

  async openPreview(name: string): Promise<void> {
    await this.rowByName(name)
      .getByRole('button', {
        name: ENTITY_DOCUMENTS_SELECTORS.previewButton,
        exact: true,
      })
      .click()
    await this.waitForVisible(this.previewDialog, 10000)
  }

  async closePreview(): Promise<void> {
    await this.previewDialog
      .locator(ENTITY_DOCUMENTS_SELECTORS.previewCloseButton)
      .click()
    await this.waitForHidden(this.previewDialog, 10000)
  }

  /** Clicks Download in the row. The caller waits for the download. */
  async download(name: string): Promise<void> {
    await this.rowByName(name)
      .getByRole('button', {
        name: ENTITY_DOCUMENTS_SELECTORS.downloadButton,
        exact: true,
      })
      .click()
  }

  /**
   * Clicks Delete in the row and answers the browser confirm.
   * @returns the text of the confirm
   */
  async deleteDocument(name: string, confirm: boolean): Promise<string> {
    let message = ''
    this.page.once('dialog', async dialog => {
      message = dialog.message()
      await (confirm ? dialog.accept() : dialog.dismiss())
    })
    await this.rowByName(name)
      .getByRole('button', {
        name: ENTITY_DOCUMENTS_SELECTORS.deleteButton,
        exact: true,
      })
      .click()
    return message
  }

  /** Opens the Add form, fills it and uploads. The form takes one file. */
  async upload(name: string, file: DocumentFile): Promise<void> {
    await this.addButton.click()
    const main = this.page.getByRole('main')
    await main
      .getByLabel(ENTITY_DOCUMENTS_SELECTORS.nameInput, { exact: true })
      .fill(name)
    await main
      .getByLabel(ENTITY_DOCUMENTS_SELECTORS.fileInput, { exact: true })
      .setInputFiles(file)
    await main
      .getByRole('button', {
        name: ENTITY_DOCUMENTS_SELECTORS.uploadButton,
        exact: true,
      })
      .click()
  }
}
