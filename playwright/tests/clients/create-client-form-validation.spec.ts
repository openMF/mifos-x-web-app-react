/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { test, expect } from '../../fixtures/test-fixtures'
import { CreateClientPage } from '../../pages/create-client.page'
import { generateE2EName } from '../../utils/naming'

/**
 * Create client: what the form refuses.
 *
 * This is the React version of
 * `playwright/tests/clients/create-client-form-validation.spec.ts` in
 * openMF/web-app. There the form is a wizard that does not offer its
 * Preview step while a required field is missing. Here the form is one
 * step: it checks its fields when Submit is clicked, shows one message
 * above the buttons and sends nothing. So each test clicks Submit,
 * expects the message and no create request, then fills the missing
 * field and expects the client to be created. The clients created that
 * way are deleted after each test.
 *
 * The web-app tests, in the same order ("hides the Preview step when"
 * became "refuses to submit when"):
 *   - the office field is left empty
 *   - firstname is blank (PERSON legal form)
 *   - lastname is blank (PERSON legal form)
 *   - fullname is blank (ENTITY legal form): an entity has no full name
 *     field here. Its name is typed into First Name or Last Name, and
 *     the form asks for one of the two.
 *   - the submitted-on date is absent
 *   - a malformed email address: kept under its title, and failing,
 *     because the form creates the client. The test checks first that
 *     no client is created, then the message.
 *
 * Left out:
 *   - "switches the name-control subtree when the legal form toggles
 *     between Person and Entity": the test looks for the full name field
 *     and the constitution select of an entity, and this form has
 *     neither. Entity only hides Middle Name.
 */

const SEEDED_HEAD_OFFICE = 'Head Office'
const SUBMITTED_ON_DATE = '01 January 2024'

const OFFICE_REQUIRED = 'Please select an office.'
const NAMES_REQUIRED = 'Please enter a first name and a last name.'
const ENTITY_NAME_REQUIRED = 'Please enter an entity name.'
const SUBMITTED_ON_REQUIRED = 'Please enter a submitted on date.'
// The message the edit form shows for the same address.
const EMAIL_INVALID = 'Please enter a valid email address.'

test.describe('Create Client - form validation', () => {
  let createClientPage: CreateClientPage

  test.beforeEach(async ({ page }) => {
    createClientPage = new CreateClientPage(page)
    await createClientPage.navigate()
  })

  test.afterEach(async ({ fineractApi }) => {
    for (const clientId of await createClientPage.createdClientIds()) {
      try {
        await fineractApi.deleteClient(clientId)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        console.warn(
          `[create-client-form-validation cleanup] client ${clientId} not deleted: ${message}`
        )
      }
    }
  })

  test('refuses to submit when the office field is left empty', async () => {
    await createClientPage.selectLegalForm('PERSON')
    await createClientPage.firstnameInput.fill(generateE2EName('noOffice'))
    await createClientPage.lastnameInput.fill('ValidLast')
    await createClientPage.fillSubmittedOnDate(SUBMITTED_ON_DATE)

    await createClientPage.expectSubmitRefused(OFFICE_REQUIRED)

    // With an office the same form is accepted.
    await createClientPage.selectOffice(SEEDED_HEAD_OFFICE)
    await createClientPage.previewAndSubmit()
  })

  test('refuses to submit when firstname is blank (PERSON legal form)', async () => {
    await createClientPage.selectOffice(SEEDED_HEAD_OFFICE)
    await createClientPage.selectLegalForm('PERSON')
    await createClientPage.lastnameInput.fill(generateE2EName('noFirstname'))
    await createClientPage.fillSubmittedOnDate(SUBMITTED_ON_DATE)

    await createClientPage.expectSubmitRefused(NAMES_REQUIRED)

    await createClientPage.firstnameInput.fill('ValidFirst')
    await createClientPage.previewAndSubmit()
  })

  test('refuses to submit when lastname is blank (PERSON legal form)', async () => {
    await createClientPage.selectOffice(SEEDED_HEAD_OFFICE)
    await createClientPage.selectLegalForm('PERSON')
    await createClientPage.firstnameInput.fill(generateE2EName('noLastname'))
    await createClientPage.fillSubmittedOnDate(SUBMITTED_ON_DATE)

    await createClientPage.expectSubmitRefused(NAMES_REQUIRED)

    await createClientPage.lastnameInput.fill('ValidLast')
    await createClientPage.previewAndSubmit()
  })

  test('refuses to submit when the name is blank (ENTITY legal form)', async () => {
    await createClientPage.selectOffice(SEEDED_HEAD_OFFICE)
    await createClientPage.selectLegalForm('ENTITY')
    await createClientPage.fillSubmittedOnDate(SUBMITTED_ON_DATE)

    await createClientPage.expectSubmitRefused(ENTITY_NAME_REQUIRED)

    await createClientPage.firstnameInput.fill(generateE2EName('entity'))
    await createClientPage.previewAndSubmit()
  })

  test('refuses to submit when the submitted-on date is absent', async () => {
    await createClientPage.selectOffice(SEEDED_HEAD_OFFICE)
    await createClientPage.selectLegalForm('PERSON')
    await createClientPage.firstnameInput.fill(generateE2EName('noDate'))
    await createClientPage.lastnameInput.fill('ValidLast')

    // The form opens with today's date in the field.
    await createClientPage.submittedOnDateInput.fill('')

    await createClientPage.expectSubmitRefused(SUBMITTED_ON_REQUIRED)

    await createClientPage.fillSubmittedOnDate(SUBMITTED_ON_DATE)
    await createClientPage.previewAndSubmit()
  })

  test('surfaces a validation error when the email field contains a malformed address', async ({
    page,
    fineractApi,
  }) => {
    const firstname = generateE2EName('badEmail')
    await createClientPage.selectOffice(SEEDED_HEAD_OFFICE)
    await createClientPage.selectLegalForm('PERSON')
    await createClientPage.firstnameInput.fill(firstname)
    await createClientPage.lastnameInput.fill('ValidLast')
    await createClientPage.fillSubmittedOnDate(SUBMITTED_ON_DATE)
    await createClientPage.emailInput.fill('not-an-email')

    const created = await createClientPage.submitAndCountCreated()

    // First what must not happen, whatever the form says about it:
    // no client is created with that address.
    test.fail(
      true,
      'MXWAR-488: The create form does not check the email address. It sends POST /clients with emailAddress "not-an-email", Fineract answers 200 and the client is created. The edit form of the same client refuses that address.'
    )
    expect(created, 'clients created with a malformed email address').toBe(0)
    expect(
      await fineractApi.findClientsByDisplayName(`${firstname} ValidLast`)
    ).toHaveLength(0)

    // Then the message, and the form still open.
    await expect(
      createClientPage.validationErrors.filter({ hasText: EMAIL_INVALID })
    ).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`${createClientPage.url}$`))

    await createClientPage.emailInput.fill('valid@example.com')
    await createClientPage.previewAndSubmit()
  })
})
