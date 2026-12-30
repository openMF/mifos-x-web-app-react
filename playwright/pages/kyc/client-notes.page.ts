/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { CLIENT_NOTES_SELECTORS } from '../../config/selectors'
import { ROUTES } from '../../config/routes'

/**
 * The notes tab of a client. Public methods match the Angular
 * `ClientNotesPage` in `openMF/web-app`.
 *
 * A note is added with the input on top, edited in its own row (there
 * is no edit dialog) and deleted after a browser confirm. The list is
 * read again from the server after each of the three, so no method
 * here reloads the page.
 */
export class ClientNotesPage extends BasePage {
  readonly url: string

  constructor(
    page: Page,
    private readonly clientId: number
  ) {
    super(page)
    this.url = ROUTES.clientNotes(clientId)
  }

  /** The input a new note is written in. */
  get noteInput(): Locator {
    return this.page
      .getByRole('main')
      .getByPlaceholder(CLIENT_NOTES_SELECTORS.noteInput)
  }

  get addButton(): Locator {
    return this.page.getByRole('main').getByRole('button', {
      name: CLIENT_NOTES_SELECTORS.addButton,
      exact: true,
    })
  }

  /** All notes of the list. */
  get noteCards(): Locator {
    return this.page.locator(CLIENT_NOTES_SELECTORS.noteItem)
  }

  /** The input of the note that is being edited. Only one is at a time. */
  get editInput(): Locator {
    return this.page.getByRole('main').getByRole('textbox', {
      name: CLIENT_NOTES_SELECTORS.editInput,
      exact: true,
    })
  }

  /** The note that shows this text. */
  noteCardByText(text: string): Locator {
    return this.noteCards.filter({ hasText: text }).first()
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(`/clients/${this.clientId}/notes`)
    )
    await this.waitForVisible(this.noteInput, 30000)
  }

  async reload(): Promise<void> {
    await this.page.reload()
    await this.waitForLoad()
  }

  /** Adds a note and waits for it in the list. */
  async addNote(text: string): Promise<void> {
    await this.noteInput.fill(text)
    await expect(this.addButton).toBeEnabled({ timeout: 15000 })
    await this.addButton.click()
    await expect(this.noteCardByText(text)).toBeVisible({ timeout: 30000 })
  }

  /** Edits a note in its row and waits for the new text in the list. */
  async editNote(currentText: string, newText: string): Promise<void> {
    const card = this.noteCardByText(currentText)
    await expect(card).toBeVisible({ timeout: 30000 })
    await card
      .getByRole('button', {
        name: CLIENT_NOTES_SELECTORS.editButton,
        exact: true,
      })
      .click()

    await this.waitForVisible(this.editInput, 15000)
    await this.editInput.fill(newText)
    await this.page
      .getByRole('main')
      .getByRole('button', {
        name: CLIENT_NOTES_SELECTORS.saveButton,
        exact: true,
      })
      .click()

    await expect(this.noteCardByText(newText)).toBeVisible({ timeout: 30000 })
  }

  /**
   * Deletes a note. The app asks in a browser confirm and then reads the
   * list again. The confirm must come: without it this method fails.
   */
  async deleteNote(text: string): Promise<void> {
    const card = this.noteCardByText(text)
    await expect(card).toBeVisible({ timeout: 30000 })
    // The click does not return while the confirm is open, so the confirm
    // is waited for and accepted alongside it.
    await Promise.all([
      this.page
        .waitForEvent('dialog', { timeout: 15000 })
        .then(dialog => dialog.accept()),
      card
        .getByRole('button', {
          name: CLIENT_NOTES_SELECTORS.deleteButton,
          exact: true,
        })
        .click(),
    ])
    await expect(card).toBeHidden({ timeout: 30000 })
  }

  async getNoteCount(): Promise<number> {
    return this.noteCards.count()
  }
}
