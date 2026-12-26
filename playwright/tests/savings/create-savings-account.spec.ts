/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { test, expect } from '../../fixtures/test-fixtures'
import { createActiveTestClient } from '../../factories/client.factory'
import { E2E_SAVINGS_PRODUCT_NAME } from '../../factories/savings.factory'
import { ClientViewPage } from '../../pages/client-view.page'
import { CreateSavingsAccountPage } from '../../pages/savings/create-savings-account.page'
import { SavingsAccountViewPage } from '../../pages/savings/savings-account-view.page'

/**
 * Savings account creation happy path.
 *
 * This is the React version of the spec with the same name in
 * `openMF/web-app`. It is not the same file, for one reason: after
 * Submit the Angular app opens the new account, and this app returns
 * to the client page. So the tests open the new account from the
 * "Saving Accounts" table of the client page, and read its id from the
 * URL after that. Everything else, and every assertion, is as in the
 * web-app spec. No web-app test is left out.
 *
 * Pattern:
 *   1. An API factory arranges the precondition, an active client.
 *   2. `ApiSetupManager` seeds the shared savings product.
 *   3. The UI drives the form end to end.
 *   4. Assertions read back through the API, not the DOM.
 */
const SUBMITTED_ON_DATE = '03 January 2024'

test.describe('Savings account · Create', () => {
  test('creates a savings account from the client applications menu @smoke', async ({
    page,
    fineractApi,
    apiSetup,
    cleanupGuard,
  }) => {
    await apiSetup.ensureMinimalSavingsProduct()
    const client = await createActiveTestClient(apiSetup, cleanupGuard)

    const clientViewPage = new ClientViewPage(page, client.resourceId)
    const createPage = new CreateSavingsAccountPage(page, client.resourceId)

    await clientViewPage.navigate()
    await clientViewPage.waitForLoad()

    // Through the menu and not by the URL of the form, so the entry
    // point is covered too.
    await clientViewPage.openNewSavingsApplication()

    await createPage.waitForLoad()
    await createPage.submitApplication({
      productName: E2E_SAVINGS_PRODUCT_NAME,
      submittedOnDate: SUBMITTED_ON_DATE,
    })

    // Back on the client page. The client is new, so the account just
    // created is its only savings account.
    await clientViewPage.waitForLoad()
    await clientViewPage.openSavingsAccount(E2E_SAVINGS_PRODUCT_NAME)

    await page.waitForURL(/\/savings-accounts\/\d+\/general/, {
      timeout: 30000,
    })
    const savingsId = Number(
      page.url().match(/savings-accounts\/(\d+)\/general/)?.[1]
    )
    expect(Number.isInteger(savingsId)).toBe(true)

    cleanupGuard.register(`savings:${savingsId}`, async () => {
      await fineractApi.deleteSavingsAccount(savingsId)
    })

    const viewPage = new SavingsAccountViewPage(
      page,
      client.resourceId,
      savingsId
    )
    await viewPage.waitForLoad()

    const account = await fineractApi.getSavingsAccount(savingsId)
    expect(account.status?.value).toBe('Submitted and pending approval')
    expect(account.clientId).toBe(client.resourceId)
    expect(account.savingsProductName).toBe(E2E_SAVINGS_PRODUCT_NAME)
    expect(account.timeline?.submittedOnDate).toEqual([2024, 1, 3])
  })

  test('carries an external id through to the created account', async ({
    page,
    fineractApi,
    apiSetup,
    cleanupGuard,
  }) => {
    await apiSetup.ensureMinimalSavingsProduct()
    const client = await createActiveTestClient(apiSetup, cleanupGuard)
    const externalId = `E2E-SAV-${Date.now()}`

    const clientViewPage = new ClientViewPage(page, client.resourceId)
    const createPage = new CreateSavingsAccountPage(page, client.resourceId)
    await createPage.navigate()
    await createPage.submitApplication({
      productName: E2E_SAVINGS_PRODUCT_NAME,
      submittedOnDate: SUBMITTED_ON_DATE,
      externalId,
    })

    await clientViewPage.waitForLoad()
    await clientViewPage.openSavingsAccount(E2E_SAVINGS_PRODUCT_NAME)

    await page.waitForURL(/\/savings-accounts\/\d+\/general/, {
      timeout: 30000,
    })
    const savingsId = Number(
      page.url().match(/savings-accounts\/(\d+)\/general/)?.[1]
    )
    expect(Number.isInteger(savingsId)).toBe(true)

    cleanupGuard.register(`savings:${savingsId}`, async () => {
      await fineractApi.deleteSavingsAccount(savingsId)
    })

    const account = await fineractApi.getSavingsAccount(savingsId)
    expect(account.externalId).toBe(externalId)
  })
})
