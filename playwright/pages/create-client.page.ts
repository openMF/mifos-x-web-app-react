/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page, Request } from '@playwright/test'
import { BasePage } from './BasePage'
import {
  CREATE_CLIENT_SELECTORS,
  CREATE_CLIENT_VALIDATION_SELECTORS,
} from '../config/selectors'
import { ROUTES } from '../config/routes'
import { fillDateField, fillIfVisible, selectOption } from './form-helpers'
import type { LegalForm, GeneralStepData } from '../types/test-data.types'

export type { LegalForm, GeneralStepData }

/** The request the form sends to create the client. */
function isCreateClientRequest(request: Request): boolean {
  return (
    request.method() === 'POST' &&
    /\/clients$/.test(new URL(request.url()).pathname)
  )
}

/** Fineract's answer to a create request of the form. */
interface CreateClientAnswer {
  status: number
  /** The id of the new client, when Fineract created one. */
  clientId?: number
}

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

  private createRequestCount = 0
  private readonly createAnswers: Promise<CreateClientAnswer>[] = []

  constructor(page: Page) {
    super(page)
    // The form has no Preview step to look at, so what it sent is the
    // only way to tell a refused submit from an accepted one.
    page.on('request', request => {
      if (isCreateClientRequest(request)) {
        this.createRequestCount += 1
      }
    })
    page.on('response', response => {
      if (isCreateClientRequest(response.request())) {
        const status = response.status()
        this.createAnswers.push(
          response.json().then(
            body => ({ status, clientId: body?.clientId ?? body?.resourceId }),
            () => ({ status })
          )
        )
      }
    })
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

  /** The message the form shows above its buttons when it refuses a submit. */
  get validationErrors(): Locator {
    return this.page.locator(CREATE_CLIENT_VALIDATION_SELECTORS.validationError)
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

  async selectOffice(office: string): Promise<void> {
    await selectOption(this.page, this.officeDropdown, office)
  }

  async selectLegalForm(legalForm: LegalForm): Promise<void> {
    await selectOption(
      this.page,
      this.legalFormDropdown,
      CREATE_CLIENT_SELECTORS.legalFormOptions[legalForm]
    )
  }

  async fillSubmittedOnDate(date: string): Promise<void> {
    await fillDateField(this.submittedOnDateInput, date)
  }

  /**
   * Clicks Submit and asserts that the form refuses: it shows `message`,
   * sends no create request and stays open.
   */
  async expectSubmitRefused(message: string | RegExp): Promise<void> {
    const sentBefore = this.createRequestCount
    await this.previewSubmitButton.click()
    await expect(
      this.validationErrors.filter({ hasText: message })
    ).toBeVisible()
    expect(
      this.createRequestCount - sentBefore,
      'create requests sent by the refused submit'
    ).toBe(0)
    await expect(this.page).toHaveURL(/\/clients\/create$/)
  }

  /**
   * The ids of the clients this form has created so far, so a spec can
   * delete them when it ends.
   */
  async createdClientIds(): Promise<number[]> {
    const answers = await Promise.all(this.createAnswers)
    return answers
      .map(answer => answer.clientId)
      .filter((id): id is number => typeof id === 'number')
  }

  /**
   * Clicks Submit and waits for what the form does with it: it either
   * shows a message above its buttons and sends nothing, or it sends
   * the create request and gets Fineract's answer. Returns how many
   * create requests Fineract accepted, 0 for a refused submit.
   */
  async submitAndCountCreated(): Promise<number> {
    const sentBefore = this.createRequestCount
    const answeredBefore = this.createAnswers.length
    await this.previewSubmitButton.click()
    await expect(async () => {
      const sent = this.createRequestCount - sentBefore
      if (sent === 0) {
        expect(
          await this.validationErrors.count(),
          'messages shown by the form'
        ).toBeGreaterThan(0)
      } else {
        expect(
          this.createAnswers.length - answeredBefore,
          'answers to the create requests'
        ).toBe(sent)
      }
    }).toPass({ timeout: 30000 })
    const answers = await Promise.all(this.createAnswers.slice(answeredBefore))
    return answers.filter(answer => answer.status >= 200 && answer.status < 300)
      .length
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
