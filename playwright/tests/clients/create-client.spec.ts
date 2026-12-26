/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { test, expect } from '../../fixtures/test-fixtures'
import { CreateClientPage } from '../../pages/create-client.page'
import { buildTestClientPayload } from '../../factories'

/**
 * Create client through the form.
 *
 * This is the React version of
 * `playwright/tests/clients/create-client.spec.ts` in openMF/web-app.
 *
 * "blocks the Preview step until every required general-step field is
 * filled" is here as "refuses to submit until every required
 * general-step field is filled". The web-app wizard does not offer its
 * Preview step while the last name is missing. This form is one step
 * and checks its fields when Submit is clicked: it shows a message
 * above the buttons and sends nothing.
 *
 * Left out:
 *   - "creates a client via the mat-stepper UI and the API echoes the
 *     same displayName + officeId @smoke": the test adds a family member
 *     in the wizard and asserts that it was saved. This form has no
 *     Family Members step. The way from the clients list through the
 *     form to a pending client is in `create-client-smoke.spec.ts`.
 */

test.describe('Create Client - CRUD', () => {
  let createClientPage: CreateClientPage

  test.beforeEach(({ page }) => {
    createClientPage = new CreateClientPage(page)
  })

  test.afterEach(async ({ fineractApi }) => {
    for (const clientId of await createClientPage.createdClientIds()) {
      try {
        await fineractApi.deleteClient(clientId)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        console.warn(
          `[create-client.spec cleanup] client ${clientId} not deleted: ${message}`
        )
      }
    }
  })

  test('refuses to submit until every required general-step field is filled', async ({
    fineractApi,
  }) => {
    const officeId = await fineractApi.getFirstOfficeId()
    const offices = await fineractApi.getOffices()
    const officeName = offices.find(
      candidate => candidate.id === officeId
    )?.name

    if (!officeName) {
      throw new Error(
        `[create-client.spec] expected office id ${officeId} to expose a name; got ${JSON.stringify(offices)}`
      )
    }

    // A complete payload from the factory, one required field short.
    const invalidPayload = buildTestClientPayload({
      office: officeName,
      lastname: '',
    })

    await createClientPage.navigate()

    await createClientPage.selectOffice(invalidPayload.office)
    await createClientPage.selectLegalForm(invalidPayload.legalForm)
    await createClientPage.firstnameInput.fill(invalidPayload.firstname)
    await createClientPage.fillSubmittedOnDate(invalidPayload.submittedOnDate)

    await createClientPage.expectSubmitRefused(
      'Please enter a first name and a last name.'
    )

    // With the last name the same form is accepted, so the refusal
    // came from that field and from nothing else.
    await createClientPage.lastnameInput.fill('Client')
    const clientId = await createClientPage.previewAndSubmit()

    const created = await fineractApi.getClient(clientId)
    expect(created.displayName).toBe(`${invalidPayload.firstname} Client`)
    expect(created.status?.value).toBe('Pending')
  })
})
