/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { test, expect } from '../../fixtures/test-fixtures'
import {
  createActiveTestClient,
  createTestClient,
} from '../../factories/client.factory'
import { E2E_SAVINGS_PRODUCT_NAME } from '../../factories/savings.factory'
import { ClientViewPage } from '../../pages/client-view.page'
import { CreateSavingsAccountPage } from '../../pages/savings/create-savings-account.page'

/**
 * Savings account creation, the guards of the form.
 *
 * This is the React version of the spec with the same name in
 * `openMF/web-app`. No web-app test is left out, but it is not the same
 * file: two of the three guards are missing in this app. Their tests
 * state what the app should do and are marked `test.fail()`, as in
 * `known-defects.spec.ts`. When a guard is added its test passes,
 * Playwright reports that as a failure, and the mark is removed.
 */
test.describe('Savings account · Create form validation', () => {
  test('hides every detail field until a product is selected', async ({
    page,
    apiSetup,
    cleanupGuard,
  }) => {
    await apiSetup.ensureMinimalSavingsProduct()
    const client = await createActiveTestClient(apiSetup, cleanupGuard)

    const createPage = new CreateSavingsAccountPage(page, client.resourceId)
    await createPage.navigate()

    // Submitted-on is not merely disabled, it is absent from the DOM.
    await expect(createPage.submittedOnDateInput).toHaveCount(0)
    await expect(createPage.productDropdown).toBeVisible()

    await createPage.selectProduct(E2E_SAVINGS_PRODUCT_NAME)
    await expect(createPage.submittedOnDateInput).toBeVisible()
  })

  test('blocks the Next button while the details step is incomplete', async ({
    page,
    apiSetup,
    cleanupGuard,
  }) => {
    await apiSetup.ensureMinimalSavingsProduct()
    const client = await createActiveTestClient(apiSetup, cleanupGuard)

    const createPage = new CreateSavingsAccountPage(page, client.resourceId)
    await createPage.navigate()
    await expect(createPage.detailsStepBody).toHaveCSS('overflow', 'visible')

    // Marked here and not at the top, so that a failure of the steps
    // above is not taken for the defect.
    test.fail(
      true,
      'MXWAR-485: The Details step is not validated: Next opens Terms with no product chosen, and Submit then posts the application without productId. Fineract answers 400 and the page shows nothing.'
    )
    // The Angular form disables Next. The step-by-step form of this app
    // blocks a step in another way: Next stays enabled, and a step with
    // an error stays open. Either way the user must not get past
    // Details before a product is chosen.
    const next = createPage.nextButton.first()
    if (await next.isEnabled()) {
      await next.click()
    }
    await expect(createPage.detailsStepBody).toHaveCSS('overflow', 'visible')
  })

  test('does not offer the Applications menu for a pending client', async ({
    page,
    apiSetup,
    cleanupGuard,
  }) => {
    // Fineract will not accept an account application for a client
    // that has not been activated, so the entry point must not be
    // offered at all.
    const client = await createTestClient(apiSetup, cleanupGuard)

    const clientViewPage = new ClientViewPage(page, client.resourceId)
    await clientViewPage.navigate()
    await clientViewPage.waitForLoad()
    await clientViewPage.openActionsMenu()

    // Marked here and not at the top, so that a failure of the steps
    // above is not taken for the defect.
    test.fail(
      true,
      'MXWAR-487: The Applications menu is offered whatever the status of the client. For a pending client New Savings Account opens the form, Fineract refuses the application with 403 (client is not active) and the page shows nothing.'
    )
    await expect(clientViewPage.applicationsMenuItem).toHaveCount(0)
  })
})
