/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'

import { BasePage } from '../BasePage'
import { ROUTES, appRoutePath } from '../../config/routes'
import { CREATE_LOAN_PRODUCT_SELECTORS } from '../../config/selectors'
import { selectFirstOption, selectOption } from '../form-helpers'
import { MultiStepForm } from './multi-step-form'

/**
 * The fields of the create loan product form the specs set. The
 * Angular form proposes a value for everything else. This form
 * proposes nothing, so the page object picks the first option of
 * every other required select.
 */
export interface LoanProductFormData {
  name: string
  /** At most four characters, unique among the loan products. */
  shortName: string
  /** Currency name as shown in the dropdown, e.g. `'US Dollar'`. */
  currency: string
  decimalPlaces: number
  principal: number
  numberOfRepayments: number
  /** Nominal interest rate per period, in percent. */
  interestRate: number
  /** Repaid every this many periods. */
  repaidEvery: number
}

/**
 * Create loan product, the step-by-step form
 * (`/products/loan-products/create/classic`). Public methods match the
 * Angular `CreateLoanProductPage` in `openMF/web-app`.
 */
export class CreateLoanProductPage extends BasePage {
  readonly url = ROUTES.loanProductCreate

  private readonly form: MultiStepForm

  constructor(page: Page) {
    super(page)
    this.form = new MultiStepForm(page)
  }

  get nameInput(): Locator {
    return this.form
      .step(CREATE_LOAN_PRODUCT_SELECTORS.stepDetails)
      .getByPlaceholder(CREATE_LOAN_PRODUCT_SELECTORS.nameInput)
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(
      /\/products\/loan-products\/create\/classic/
    )
    await this.waitForVisible(this.nameInput, 30000)
  }

  async fill(data: LoanProductFormData): Promise<void> {
    const s = CREATE_LOAN_PRODUCT_SELECTORS

    const details = this.form.step(s.stepDetails)
    await this.nameInput.fill(data.name)
    await details.getByPlaceholder(s.shortNameInput).fill(data.shortName)
    await this.form.next(s.stepDetails, s.stepCurrency)

    const currency = this.form.step(s.stepCurrency)
    await selectOption(
      this.page,
      currency.getByRole('combobox', { name: s.currencyDropdown }),
      data.currency
    )
    await currency
      .locator(s.decimalPlacesInput)
      .fill(String(data.decimalPlaces))
    await currency.locator(s.inMultiplesOfInput).fill('0')
    await this.form.next(s.stepCurrency, s.stepSettings)

    const settings = this.form.step(s.stepSettings)
    for (const name of s.settingsDropdowns) {
      await selectFirstOption(
        this.page,
        settings.getByRole('combobox', { name, exact: true })
      )
    }
    await this.form.next(s.stepSettings, s.stepTerms)

    const terms = this.form.step(s.stepTerms)
    await terms.locator(s.principalInput).fill(String(data.principal))
    await terms
      .locator(s.numberOfRepaymentsInput)
      .fill(String(data.numberOfRepayments))
    await terms.locator(s.interestRateInput).fill(String(data.interestRate))
    await selectFirstOption(
      this.page,
      terms.getByRole('combobox', {
        name: s.interestFrequencyDropdown,
        exact: true,
      })
    )
    await terms.locator(s.repaidEveryInput).fill(String(data.repaidEvery))
    await selectFirstOption(
      this.page,
      terms.getByRole('combobox', {
        name: s.repaidEveryTypeDropdown,
        exact: true,
      })
    )
  }

  /** Walks the remaining steps, submits and waits until the app has left the form. */
  async submit(): Promise<void> {
    const s = CREATE_LOAN_PRODUCT_SELECTORS
    await this.form.next(s.stepTerms, s.stepCharges)
    await this.form.next(s.stepCharges, s.stepAccounting)
    await this.form.submit(s.stepAccounting)
    await this.page.waitForURL(
      url => !appRoutePath(url).includes('/loan-products/create'),
      { timeout: 30000 }
    )
  }
}
