/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from './BasePage'
import { CREATE_CLIENT_SELECTORS } from '../config/selectors'
import { ROUTES } from '../config/routes'
import { fillDateField, fillIfVisible, selectOption } from './form-helpers'
import type { LegalForm, GeneralStepData } from '../types/test-data.types'

export type { LegalForm, GeneralStepData }

/**
 * The create-client form.
 *
 * In `openMF/web-app` this is a wizard: General, Family Members,
 * sometimes Address, then Preview. Here it is one form with a Submit
 * button. The method names are those of the Angular `CreateClientPage`,
 * so a spec that fills the general data and submits is the same file in
 * both repos.
 */
export class CreateClientPage extends BasePage {
  readonly url = ROUTES.clientCreate

  constructor(page: Page) {
    super(page)
  }

  private byLabel(label: string): Locator {
    return this.page.getByRole('main').getByLabel(label)
  }

  get officeDropdown(): Locator {
    return this.page.getByRole('combobox', {
      name: CREATE_CLIENT_SELECTORS.officeLabel,
    })
  }

  get legalFormDropdown(): Locator {
    return this.page.getByRole('combobox', {
      name: CREATE_CLIENT_SELECTORS.legalFormLabel,
    })
  }

  get firstnameInput(): Locator {
    return this.byLabel(CREATE_CLIENT_SELECTORS.firstnameLabel)
  }

  get middlenameInput(): Locator {
    return this.byLabel(CREATE_CLIENT_SELECTORS.middlenameLabel)
  }

  get lastnameInput(): Locator {
    return this.byLabel(CREATE_CLIENT_SELECTORS.lastnameLabel)
  }

  get externalIdInput(): Locator {
    return this.byLabel(CREATE_CLIENT_SELECTORS.externalIdLabel)
  }

  get mobileInput(): Locator {
    return this.byLabel(CREATE_CLIENT_SELECTORS.mobileLabel)
  }

  get emailInput(): Locator {
    return this.byLabel(CREATE_CLIENT_SELECTORS.emailLabel)
  }

  get dateOfBirthInput(): Locator {
    return this.byLabel(CREATE_CLIENT_SELECTORS.dateOfBirthLabel)
  }

  get submittedOnDateInput(): Locator {
    return this.byLabel(CREATE_CLIENT_SELECTORS.submittedOnLabel)
  }

  get activeCheckbox(): Locator {
    return this.page.getByRole('checkbox', {
      name: CREATE_CLIENT_SELECTORS.activeLabel,
    })
  }

  get activationDateInput(): Locator {
    return this.byLabel(CREATE_CLIENT_SELECTORS.activationDateLabel)
  }

  get previewSubmitButton(): Locator {
    return this.page.getByRole('button', {
      name: CREATE_CLIENT_SELECTORS.submitButton,
    })
  }

  /**
   * A step of the Angular wizard, by its label. This form has no steps,
   * so this matches nothing and `count()` is 0. A shared spec asks for an
   * optional step this way before it goes there.
   */
  stepHeader(label: string): Locator {
    return this.page
      .getByRole('main')
      .getByRole('tab', { name: label, exact: true })
  }

  async goToStep(label: string): Promise<void> {
    throw new Error(
      `CreateClientPage.goToStep: this form has no "${label}" step. ` +
        'Check `stepHeader(label).count()` before going to an optional step.'
    )
  }

  async fillAddressStep(addresses: unknown[] = []): Promise<void> {
    throw new Error(
      `CreateClientPage.fillAddressStep: this form has no Address step ` +
        `(${addresses.length} address(es) given).`
    )
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(/\/clients\/create$/)
    await this.waitForVisible(this.officeDropdown, 30000)
  }

  /**
   * Asserts that the app refuses to let this user create a client.
   *
   * This app checks the permission before it shows the form: in place
   * of the form there is a panel that names the missing permission, so
   * nothing is filled and `data` is not used. The Angular app opens the
   * form and shows the refusal of the backend after the submit.
   *
   * @param _data - Values for the form, unused here.
   * @param permission - The permission the user lacks, e.g. `'CREATE_CLIENT'`.
   */
  async expectCreateRefused(
    _data: GeneralStepData,
    permission: string
  ): Promise<void> {
    await expect(this.page).toHaveURL(/\/clients\/create$/)
    const panel = this.page.getByRole(CREATE_CLIENT_SELECTORS.notAuthorizedRole)
    await expect(panel).toBeVisible({ timeout: 15000 })
    await expect(
      panel.getByRole('heading', {
        name: CREATE_CLIENT_SELECTORS.notAuthorizedTitle,
      })
    ).toBeVisible()
    await expect(panel).toContainText(permission)
    await expect(this.officeDropdown).toHaveCount(0)
  }

  async fillGeneralStep(data: GeneralStepData): Promise<void> {
    await selectOption(this.page, this.officeDropdown, data.office)
    await selectOption(
      this.page,
      this.legalFormDropdown,
      CREATE_CLIENT_SELECTORS.legalFormOptions[data.legalForm]
    )
    await fillIfVisible(this.firstnameInput, data.firstname)
    await fillIfVisible(this.middlenameInput, data.middlename)
    await fillIfVisible(this.lastnameInput, data.lastname)
    await fillIfVisible(this.externalIdInput, data.externalId)
    await fillIfVisible(this.mobileInput, data.mobileNo)
    await fillIfVisible(this.emailInput, data.email)
    if (data.dateOfBirth) {
      await fillDateField(this.dateOfBirthInput, data.dateOfBirth)
    }
    if (data.submittedOnDate) {
      await fillDateField(this.submittedOnDateInput, data.submittedOnDate)
    }
    if (data.active) {
      await this.activeCheckbox.check()
      if (data.activationDate) {
        await fillDateField(this.activationDateInput, data.activationDate)
      }
    }
  }

  /**
   * Submits the form and returns the id of the new client, read from the
   * address of the client page the app opens.
   */
  async previewAndSubmit(): Promise<number> {
    await expect(this.previewSubmitButton).toBeEnabled()
    await Promise.all([
      this.page.waitForURL(/\/clients\/\d+(?:\/general)?$/, { timeout: 30000 }),
      this.previewSubmitButton.click(),
    ])
    const match = this.page
      .url()
      .match(/\/clients\/(\d+)(?:\/general)?(?:[/?#]|$)/)
    if (!match) {
      throw new Error(
        `CreateClientPage.previewAndSubmit: no client id in ${this.page.url()}`
      )
    }
    return Number(match[1])
  }
}
