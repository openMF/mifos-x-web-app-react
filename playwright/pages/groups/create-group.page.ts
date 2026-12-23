/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { CREATE_GROUP_SELECTORS } from '../../config/selectors'
import { ROUTES } from '../../config/routes'
import { fillDateField, selectOption } from '../form-helpers'

/** What Fineract answered to the create request of the form. */
export interface CreateGroupAnswer {
  status: number
  /** The body the form sent. */
  requestBody: string
  /** The body of the answer. */
  body: string
  /** The id of the new group, when Fineract created one. */
  groupId?: number
}

/**
 * The create group form. Public methods match the Angular
 * `CreateGroupPage` in `openMF/web-app` for the parts this form has.
 *
 * Not here, because the form has no control for it: the client member
 * picker (`addClientMember`, `removeClientMember`, `stagedClientByName`,
 * `selectedClientItems`).
 *
 * `submit()` returns the id of the new group, as in web-app. There it
 * is read from the group page the app opens. This form goes back to
 * the groups list, so here it is read from Fineract's answer.
 */
export class CreateGroupPage extends BasePage {
  readonly url = ROUTES.groupCreate

  constructor(page: Page) {
    super(page)
  }

  get nameInput(): Locator {
    return this.page.locator(CREATE_GROUP_SELECTORS.nameInput)
  }

  get officeDropdown(): Locator {
    return this.page.getByRole('combobox', {
      name: CREATE_GROUP_SELECTORS.officeDropdown,
      exact: true,
    })
  }

  get staffDropdown(): Locator {
    return this.page.getByRole('combobox', {
      name: CREATE_GROUP_SELECTORS.staffDropdown,
      exact: true,
    })
  }

  get submittedOnDateInput(): Locator {
    return this.page.locator(CREATE_GROUP_SELECTORS.submittedOnDateInput)
  }

  get activeCheckbox(): Locator {
    return this.page.locator(CREATE_GROUP_SELECTORS.activeCheckbox)
  }

  /** In the page only while Active is ticked: expect a count of 0, not a hidden input. */
  get activationDateInput(): Locator {
    return this.page.locator(CREATE_GROUP_SELECTORS.activationDateInput)
  }

  get externalIdInput(): Locator {
    return this.page.locator(CREATE_GROUP_SELECTORS.externalIdInput)
  }

  get submitButton(): Locator {
    return this.page.getByRole('button', {
      name: CREATE_GROUP_SELECTORS.submitButton,
      exact: true,
    })
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(/\/groups\/create/)
    await this.waitForVisible(this.nameInput, 30000)
  }

  async fillName(name: string): Promise<void> {
    await this.nameInput.fill(name)
  }

  async selectOffice(officeName: string): Promise<void> {
    await selectOption(this.page, this.officeDropdown, officeName)
  }

  async fillSubmittedOnDate(value: string): Promise<void> {
    await fillDateField(this.submittedOnDateInput, value)
  }

  /**
   * Ticks or unticks Active and waits for the activation date input to
   * come or go.
   *
   * The checkbox is rendered with no size and its label is not connected
   * to it, so it cannot be clicked. It still takes the keyboard, and
   * that is how it is switched here. `create-group.spec.ts` keeps a
   * failing test for the click.
   */
  async setActive(active: boolean): Promise<void> {
    const isChecked =
      (await this.activeCheckbox.getAttribute('aria-checked')) === 'true'
    if (isChecked !== active) {
      await this.activeCheckbox.press('Space')
    }

    if (active) {
      await expect(this.activationDateInput).toBeVisible({ timeout: 15000 })
    } else {
      await expect(this.activationDateInput).toHaveCount(0, { timeout: 15000 })
    }
  }

  /** Call `setActive(true)` first: the input is not there otherwise. */
  async fillActivationDate(value: string): Promise<void> {
    await fillDateField(this.activationDateInput, value)
  }

  async fillExternalId(value: string): Promise<void> {
    await this.externalIdInput.fill(value)
  }

  /**
   * Clicks Submit and returns what the form sent and what Fineract
   * answered, whether Fineract took the group or refused it. A refusal
   * is shown as a browser alert, which Playwright closes by itself.
   */
  async submitAndReadAnswer(): Promise<CreateGroupAnswer> {
    await expect(this.submitButton).toBeEnabled({ timeout: 15000 })
    const answered = this.page.waitForResponse(
      response =>
        response.request().method() === 'POST' &&
        /\/groups$/.test(new URL(response.url()).pathname),
      { timeout: 30000 }
    )
    await this.submitButton.click()
    const response = await answered

    const body = await response.text()
    let groupId: number | undefined
    try {
      const parsed = JSON.parse(body)
      const id = parsed?.resourceId ?? parsed?.groupId
      groupId = typeof id === 'number' ? id : undefined
    } catch {
      groupId = undefined
    }
    return {
      status: response.status(),
      requestBody: response.request().postData() ?? '',
      body,
      groupId: response.ok() ? groupId : undefined,
    }
  }

  /**
   * Submits the form, waits for the groups list the app goes back to
   * and returns the id of the new group.
   */
  async submit(): Promise<number> {
    const answer = await this.submitAndReadAnswer()
    if (answer.groupId === undefined) {
      throw new Error(
        `CreateGroupPage.submit: no group was created. POST /groups ${answer.requestBody} ` +
          `was answered ${answer.status} ${answer.body}`
      )
    }
    await expect(this.page).toHaveURL(new RegExp(`${ROUTES.groups}$`), {
      timeout: 30000,
    })
    return answer.groupId
  }
}
