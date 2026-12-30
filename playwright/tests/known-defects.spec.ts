/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { test, expect } from '../fixtures/test-fixtures'
import { createActiveTestClient } from '../factories/client.factory'
import { createTestClient } from '../factories/client.factory'
import { createActiveLoan } from '../factories/loan.factory'
import { ROUTES } from '../config/routes'
import { ClientViewPage } from '../pages/client-view.page'
import { LoanAccountViewPage } from '../pages/loans/loan-account-view.page'

/**
 * Defects of the app that the shared specs had to step around.
 *
 * Each test states what the app should do and is marked `test.fail()`,
 * so it is green while the defect is there. When the defect is fixed the
 * test passes, Playwright reports that as a failure, and that is the
 * signal to remove the test and the workaround it names.
 */
test.describe('Known defects', () => {
  // Workaround: `LoanAccountViewPage` is the loan's row on the client
  // page, and `ROUTES.loanAccountView` points at the client page.
  test('a loan in the client page opens the loan account', async ({
    page,
    apiSetup,
    cleanupGuard,
  }) => {
    test.fail(
      true,
      'MXWAR-199: The loan account view is routed only under /groups. The row links to /clients/:id/loans-accounts/:loanId/general, which is the 404 page.'
    )
    const client = await createActiveTestClient(apiSetup, cleanupGuard)
    const loan = await createActiveLoan(
      apiSetup,
      cleanupGuard,
      client.resourceId
    )
    const loanView = new LoanAccountViewPage(
      page,
      client.resourceId,
      loan.resourceId
    )

    await loanView.navigate()
    await loanView.waitForLoad()
    await loanView.loanRow.getByRole('cell').nth(1).click()

    await expect(page).toHaveURL(
      new RegExp(
        `/clients/${client.resourceId}/loans-accounts/${loan.resourceId}/general$`
      )
    )
    await expect(page.getByRole('heading', { name: '404' })).toBeHidden()
    await expect(page.getByRole('main')).toBeVisible()
  })

  // Workaround: `ClientViewPage.waitForClientLoaded` is called before a
  // tab or the header menu of the client page is used.
  test('a tab of the client page opens while the client is loading', async ({
    page,
    apiSetup,
    cleanupGuard,
  }) => {
    const client = await createTestClient(apiSetup, cleanupGuard)
    const clientView = new ClientViewPage(page, client.resourceId)

    // The page is open and has asked for the client. The answer is held
    // back, so the page is still loading the client.
    const release = await clientView.navigateHoldingClient()
    const clicked = await clientView.clickPersonalDataTabIfOffered()

    // While it loads the page may offer the tab or not. If it does, the
    // tab leads to this client. If it does not, the page stays where it
    // is. In neither case does it leave for another address.
    test.fail(
      true,
      'MXWAR-489: The tabs of the client page are drawn before the client has arrived and lead to /clients/undefined/<tab> until then.'
    )
    await expect(page).toHaveURL(
      new RegExp(
        `${clicked ? ROUTES.clientPersonalData(client.resourceId) : clientView.url}$`
      )
    )

    // Once the client is there the tab opens in any case.
    release()
    await clientView.gotoPersonalDataTab()
  })
})
