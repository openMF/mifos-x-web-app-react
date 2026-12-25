/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'

import { MULTI_STEP_FORM_SELECTORS } from '../../config/selectors'

/**
 * The step-by-step form the product forms are built on. Every step
 * stays in the page and only the open one can be used, so the page
 * objects look a field up inside its step and move on with `next`.
 */
export class MultiStepForm {
  constructor(private readonly page: Page) {}

  /** The block of the step with this title, e.g. `'TERMS'`. */
  step(title: string): Locator {
    return this.page.locator(MULTI_STEP_FORM_SELECTORS.step(title))
  }

  /** Leaves the step `from` with Next and waits until `to` is open. */
  async next(from: string, to: string): Promise<void> {
    await this.step(from)
      .getByRole('button', { name: MULTI_STEP_FORM_SELECTORS.nextButton })
      .click()
    // A step opens with an animation and is clipped until it ends.
    await expect(
      this.step(to).locator(MULTI_STEP_FORM_SELECTORS.stepBody)
    ).toHaveCSS('overflow', 'visible')
  }

  /** Submits the form from its last step. */
  async submit(lastStep: string): Promise<void> {
    await this.step(lastStep)
      .getByRole('button', { name: MULTI_STEP_FORM_SELECTORS.submitButton })
      .click()
  }
}
