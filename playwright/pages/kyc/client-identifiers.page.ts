/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { CLIENT_IDENTIFIERS_SELECTORS } from '../../config/selectors'
import { ROUTES } from '../../config/routes'
import { selectOption, selectFirstOption } from '../form-helpers'

/**
 * The identities tab of a client. Public methods match the Angular
 * `ClientIdentifiersPage` in `openMF/web-app`.
 *
 * The add dialog here has its own form: document type, document key,
 * status and description. It asks for no file name. Each identifier is
 * a block of the list, not a table row.
 */
export class ClientIdentifiersPage extends BasePage {
  readonly url: string

  constructor(
    page: Page,
    private readonly clientId: number
  ) {
    super(page)
    this.url = ROUTES.clientIdentities(clientId)
  }

  get addButton(): Locator {
    return this.page.getByRole('main').getByRole('button', {
      name: CLIENT_IDENTIFIERS_SELECTORS.addButton,
      exact: true,
    })
  }

  /** All identifiers of the list. */
  get identifierRows(): Locator {
    return this.page.locator(CLIENT_IDENTIFIERS_SELECTORS.row)
  }

  /** The open add dialog. */
  get dialog(): Locator {
    return this.page.getByRole('dialog', {
      name: CLIENT_IDENTIFIERS_SELECTORS.addDialogTitle,
    })
  }

  get documentTypeDropdown(): Locator {
    return this.dialog.getByRole('combobox', {
      name: CLIENT_IDENTIFIERS_SELECTORS.documentTypeDropdown,
    })
  }

  get statusDropdown(): Locator {
    return this.dialog.getByRole('combobox', {
      name: CLIENT_IDENTIFIERS_SELECTORS.statusDropdown,
    })
  }

  get documentKeyInput(): Locator {
    return this.dialog.getByLabel(
      CLIENT_IDENTIFIERS_SELECTORS.documentKeyInput,
      { exact: true }
    )
  }

  get descriptionInput(): Locator {
    return this.dialog.getByLabel(
      CLIENT_IDENTIFIERS_SELECTORS.descriptionInput,
      { exact: true }
    )
  }

  /** The identifier that shows this document key. */
  identifierRowByKey(documentKey: string): Locator {
    return this.identifierRows.filter({ hasText: documentKey }).first()
  }

  /** The Add button is disabled until the document types are loaded. */
  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(`/clients/${this.clientId}/identities`)
    )
    await this.waitForVisible(this.addButton, 30000)
    await expect(this.addButton).toBeEnabled({ timeout: 30000 })
  }

  async openAddDialog(): Promise<void> {
    await this.addButton.click()
    await this.waitForVisible(this.dialog, 15000)
    await this.waitForVisible(this.documentKeyInput, 15000)
  }

  /**
   * Adds an identifier through the dialog. Without a document type the
   * first one is taken: the types are tenant configuration.
   */
  async addIdentifier(data: {
    documentKey: string
    documentType?: string
    status?: string
    description?: string
  }): Promise<void> {
    await this.openAddDialog()

    if (data.documentType) {
      await selectOption(
        this.page,
        this.documentTypeDropdown,
        data.documentType
      )
    } else {
      await selectFirstOption(this.page, this.documentTypeDropdown)
    }

    await selectOption(this.page, this.statusDropdown, data.status ?? 'Active')
    await this.documentKeyInput.fill(data.documentKey)

    if (data.description) {
      await this.descriptionInput.fill(data.description)
    }

    const submit = this.dialog.getByRole('button', {
      name: CLIENT_IDENTIFIERS_SELECTORS.dialogSubmitButton,
      exact: true,
    })
    await expect(submit).toBeEnabled({ timeout: 15000 })
    await submit.click()
    await expect(this.dialog).toBeHidden({ timeout: 15000 })
  }

  /** Deletes an identifier and confirms in the alert dialog. */
  async deleteIdentifier(documentKey: string): Promise<void> {
    const row = this.identifierRowByKey(documentKey)
    await expect(row).toBeVisible({ timeout: 30000 })
    await row
      .getByRole('button', {
        name: CLIENT_IDENTIFIERS_SELECTORS.deleteRowButton,
      })
      .click()

    const confirmDialog = this.page.getByRole(
      CLIENT_IDENTIFIERS_SELECTORS.confirmDialogRole
    )
    await this.waitForVisible(confirmDialog, 15000)
    await confirmDialog
      .getByRole('button', {
        name: CLIENT_IDENTIFIERS_SELECTORS.confirmDeleteButton,
        exact: true,
      })
      .click()
    await expect(confirmDialog).toBeHidden({ timeout: 15000 })
  }
}
