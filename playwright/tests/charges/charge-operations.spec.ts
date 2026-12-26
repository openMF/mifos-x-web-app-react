/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { test, expect } from '../../fixtures/test-fixtures'
import { createActiveTestClient } from '../../factories/client.factory'
import {
  createTestClientCharge,
  E2E_CHARGE_NAMES,
} from '../../factories/charge.factory'
import { ClientChargesPage } from '../../pages/charges/client-charges.page'
import { ChargeViewPage } from '../../pages/charges/charge-view.page'
import { ROUTES } from '../../config/routes'

/**
 * Client charge operations: list, waive and delete.
 *
 * This is the React version of
 * `openMF/web-app:playwright/tests/charges/charge-operations.spec.ts`.
 * It is not one of the shared files. Two web-app tests are left out:
 *
 *   - 'pays a charge and reduces the outstanding amount': this app has
 *     no pay form. The last test here states what the Pay button
 *     should do.
 *   - 'shows the charge in the read-only charges overview': this app has
 *     no charges overview. Its button on the client page is disabled.
 *
 * Each test needs a charge and creates it through the API, so a broken
 * Add Charge form does not fail them. That form has its own spec.
 *
 * Fineract deletes a client charge only while nothing is paid or waived
 * on it. The waive test leaves a charge the `CleanupGuard` cannot
 * remove; the guard records that and goes on.
 */
const DUE_DATE = '15 January 2024'

test.describe('Client charges · Operations', () => {
  test('lists a charge on the client general tab', async ({
    page,
    apiSetup,
    cleanupGuard,
  }) => {
    const client = await createActiveTestClient(apiSetup, cleanupGuard)
    await createTestClientCharge(apiSetup, cleanupGuard, client.resourceId, {
      dueDate: DUE_DATE,
    })

    const chargesPage = new ClientChargesPage(page, client.resourceId)
    await chargesPage.navigate()
    await chargesPage.waitForLoad()
    await chargesPage.waitForCharge(E2E_CHARGE_NAMES.specifiedDueDate)

    // Outstanding is the last data column; a freshly created charge
    // should be fully outstanding.
    const outstanding = await chargesPage.getChargeCellText(
      E2E_CHARGE_NAMES.specifiedDueDate,
      5
    )
    expect(outstanding).toContain('100')
  })

  test('waives a charge from the detail view', async ({
    page,
    fineractApi,
    apiSetup,
    cleanupGuard,
  }) => {
    const client = await createActiveTestClient(apiSetup, cleanupGuard)
    const charge = await createTestClientCharge(
      apiSetup,
      cleanupGuard,
      client.resourceId,
      { dueDate: DUE_DATE }
    )

    const chargeView = new ChargeViewPage(
      page,
      client.resourceId,
      charge.resourceId
    )
    await chargeView.navigate()
    await chargeView.waitForLoad()
    await chargeView.waiveCharge()

    // Waive does not leave the page, so the API is the only clear sign
    // that it is done.
    await expect
      .poll(
        async () => {
          const details = await fineractApi.getClientCharge(
            client.resourceId,
            charge.resourceId
          )
          return details.isWaived
        },
        { timeout: 30000 }
      )
      .toBe(true)

    const details = await fineractApi.getClientCharge(
      client.resourceId,
      charge.resourceId
    )
    expect(details.amountWaived).toBe(100)
    expect(details.amountOutstanding).toBe(0)
  })

  test('deletes an unpaid charge and returns to the general tab', async ({
    page,
    fineractApi,
    apiSetup,
    cleanupGuard,
  }) => {
    const client = await createActiveTestClient(apiSetup, cleanupGuard)
    const charge = await createTestClientCharge(
      apiSetup,
      cleanupGuard,
      client.resourceId,
      { dueDate: DUE_DATE }
    )

    const chargeView = new ChargeViewPage(
      page,
      client.resourceId,
      charge.resourceId
    )
    await chargeView.navigate()
    await chargeView.waitForLoad()
    await chargeView.deleteCharge()

    const charges = await fineractApi.getClientCharges(client.resourceId)
    expect(
      charges.find(entry => entry?.id === charge.resourceId)
    ).toBeUndefined()
  })

  // Fails while the defect is there. When it starts to pass, remove it
  // and bring over 'pays a charge and reduces the outstanding amount'.
  test('the Pay button of the detail view opens the pay form', async ({
    page,
    apiSetup,
    cleanupGuard,
  }) => {
    const client = await createActiveTestClient(apiSetup, cleanupGuard)
    const charge = await createTestClientCharge(
      apiSetup,
      cleanupGuard,
      client.resourceId,
      { dueDate: DUE_DATE }
    )

    const chargeView = new ChargeViewPage(
      page,
      client.resourceId,
      charge.resourceId
    )
    await chargeView.navigate()
    await chargeView.waitForLoad()
    await expect(chargeView.payButton).toBeEnabled({ timeout: 15000 })

    // Marked here and not at the top, so that a failure of the steps
    // above is not taken for the defect.
    test.fail(
      true,
      'MXWAR-321: No pay form is routed. The Pay button goes to /clients/:clientId/charges/:chargeId/pay, which is the 404 page.'
    )
    await chargeView.payButton.click()

    await expect(page).toHaveURL(
      new RegExp(
        `${ROUTES.clientChargePay(client.resourceId, charge.resourceId)}$`
      )
    )
    await expect(chargeView.pageContent).toBeVisible()
    await expect(chargeView.notFoundHeading).toBeHidden()
  })
})
