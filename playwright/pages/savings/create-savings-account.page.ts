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
  CREATE_SAVINGS_ACCOUNT_SELECTORS,
  MULTI_STEP_FORM_SELECTORS,
} from '../../config/selectors'
import { ROUTES, appRoutePath } from '../../config/routes'
import { fillDateField, fillIfVisible, selectOption } from '../form-helpers'
import { MultiStepForm } from '../products/multi-step-form'

/**
 * Create savings account for a client. Public methods match the Angular
 * `CreateSavingsAccountPage` in `openMF/web-app`, as far as this form
 * goes.
 *
 * The Angular form has four steps (Details, Terms, Charges, Preview).
 * This one has two: Details, and Terms, which only shows placeholders
 * and holds Submit. So there is no interest rate field here, and the
 * account is created with the defaults of its product.
 */
export class CreateSavingsAccountPage extends BasePage {
  readonly url: string
  private readonly form: MultiStepForm

  constructor(
    page: Page,
    private readonly clientId: number
  ) {
    super(page)
    this.url = ROUTES.savingsAccountCreate(clientId)
    this.form = new MultiStepForm(page)
  }

  private get detailsStep(): Locator {
    return this.form.step(CREATE_SAVINGS_ACCOUNT_SELECTORS.stepDetails)
  }

  private get termsStep(): Locator {
    return this.form.step(CREATE_SAVINGS_ACCOUNT_SELECTORS.stepTerms)
  }

  /** The only field of the Details step until a product is chosen. */
  get productDropdown(): Locator {
    return this.detailsStep.getByRole('combobox', {
      name: CREATE_SAVINGS_ACCOUNT_SELECTORS.productDropdown,
    })
  }

  get submittedOnDateInput(): Locator {
    return this.detailsStep.locator(
      CREATE_SAVINGS_ACCOUNT_SELECTORS.submittedOnDateInput
    )
  }

  get externalIdInput(): Locator {
    return this.detailsStep.getByPlaceholder(
      CREATE_SAVINGS_ACCOUNT_SELECTORS.externalIdInput
    )
  }

  /** Next of the Details step, the only step that has a next one. */
  get nextButton(): Locator {
    return this.detailsStep.getByRole('button', {
      name: MULTI_STEP_FORM_SELECTORS.nextButton,
    })
  }

  /** Submit of the Terms step, the last one. */
  get submitButton(): Locator {
    return this.termsStep.getByRole('button', {
      name: MULTI_STEP_FORM_SELECTORS.submitButton,
    })
  }

  /**
   * The part of the Details step that opens and closes. It is clipped
   * (`overflow: hidden`) unless the step is the open one.
   */
  get detailsStepBody(): Locator {
    return this.detailsStep.locator(MULTI_STEP_FORM_SELECTORS.stepBody)
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(`/clients/${this.clientId}/savings-accounts/create`)
    )
    await this.waitForVisible(this.productDropdown, 30000)
  }

  /** Picks the product and waits for the fields that appear with it. */
  async selectProduct(productName: string): Promise<void> {
    await selectOption(this.page, this.productDropdown, productName)
    await this.waitForVisible(this.submittedOnDateInput, 15000)
  }

  /** Fills the Details step. A product must be chosen first. */
  async fillDetailsStep(data: {
    submittedOnDate: string
    externalId?: string
  }): Promise<void> {
    await fillDateField(this.submittedOnDateInput, data.submittedOnDate)
    await fillIfVisible(this.externalIdInput, data.externalId)
  }

  /** Leaves Details with Next and waits until Terms is open. */
  async goToNextStep(): Promise<void> {
    await this.waitForVisible(this.nextButton, 15000)
    await expect(this.nextButton).toBeEnabled({ timeout: 15000 })
    await this.form.next(
      CREATE_SAVINGS_ACCOUNT_SELECTORS.stepDetails,
      CREATE_SAVINGS_ACCOUNT_SELECTORS.stepTerms
    )
  }

  /**
   * Product, details, Next, Submit. Waits until the app has left the
   * form, which it does only after the application is accepted.
   */
  async submitApplication(data: {
    productName: string
    submittedOnDate: string
    externalId?: string
    interestRate?: string
  }): Promise<void> {
    if (data.interestRate !== undefined) {
      throw new Error(
        'CreateSavingsAccountPage.submitApplication: this form has no ' +
          'interest rate field, the account takes the rate of its product.'
      )
    }
    await this.selectProduct(data.productName)
    await this.fillDetailsStep(data)
    await this.goToNextStep()
    await this.waitForVisible(this.submitButton, 15000)
    await this.submitButton.click()
    await this.page.waitForURL(url => appRoutePath(url) !== this.url, {
      timeout: 30000,
    })
  }
}
