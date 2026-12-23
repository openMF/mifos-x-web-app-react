/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { test, expect } from '../../fixtures/test-fixtures'
import { createActiveTestClient } from '../../factories/client.factory'
import { FamilyMembersPage } from '../../pages/kyc/family-members.page'

/**
 * Client KYC: family members.
 *
 * This is the React version of
 * `openMF/web-app:playwright/tests/kyc/family-members.spec.ts`. It is
 * not one of the shared files, for one reason: the web-app spec skips
 * its three tests when the tenant has no relationship or gender code
 * values, and the E2E backend starts with none, so there they would
 * never run. Here each test first makes sure one value of each exists,
 * and then expects the form to offer them. No web-app test is left out,
 * and nothing else is changed in this file.
 *
 * One difference is in the page object. This form keeps Submit disabled
 * without an age and a date of birth; the Angular form and Fineract ask
 * for neither. The tests give none, as in web-app, so
 * `FamilyMembersPage.fillForm` fills in an age and a date of birth of
 * its own.
 *
 * The values a test picks are still read from the form, not written
 * here: relationship and gender are tenant configuration, and a tenant
 * may have other values before the seeded ones.
 */
const RELATIONSHIP_CODE = 'RELATIONSHIP'
const GENDER_CODE = 'Gender'
const RELATIONSHIP_NAME = 'E2E Relationship'
const GENDER_NAME = 'E2E Gender'

test.describe('Client KYC · Family members', () => {
  test.beforeEach(async ({ fineractApi }) => {
    await fineractApi.ensureCodeValue(RELATIONSHIP_CODE, RELATIONSHIP_NAME, {
      description: 'Seeded for Playwright family member tests',
    })
    await fineractApi.ensureCodeValue(GENDER_CODE, GENDER_NAME, {
      description: 'Seeded for Playwright family member tests',
    })
  })

  test('adds a family member and lists it on the tab', async ({
    page,
    fineractApi,
    apiSetup,
    cleanupGuard,
  }) => {
    const client = await createActiveTestClient(apiSetup, cleanupGuard)

    const familyPage = new FamilyMembersPage(page, client.resourceId)
    await familyPage.openAddForm()

    const relationships = await familyPage.getDropdownOptions(
      familyPage.relationshipDropdown
    )
    const genders = await familyPage.getDropdownOptions(
      familyPage.genderDropdown
    )
    expect(relationships).toContain(RELATIONSHIP_NAME)
    expect(genders).toContain(GENDER_NAME)

    const firstName = `E2E${Date.now()}`
    await familyPage.fillForm({
      firstName,
      lastName: 'Relative',
      relationship: relationships[0],
      gender: genders[0],
    })
    await familyPage.submitForm()

    await expect(familyPage.memberPanelByName(firstName)).toBeVisible({
      timeout: 30000,
    })

    // Cleanup must run before the client deleter, and the guard flushes
    // last-in-first-out, so registering here is correct.
    const members = await fineractApi.getClientFamilyMembers(client.resourceId)
    const created = members.find(member => member?.firstName === firstName)
    expect(created).toBeDefined()
    cleanupGuard.register(`familyMember:${created.id}`, async () => {
      await fineractApi.deleteClientFamilyMember(client.resourceId, created.id)
    })
  })

  test('edits an existing family member', async ({
    page,
    fineractApi,
    apiSetup,
    cleanupGuard,
  }) => {
    const client = await createActiveTestClient(apiSetup, cleanupGuard)

    const familyPage = new FamilyMembersPage(page, client.resourceId)
    await familyPage.openAddForm()

    const relationships = await familyPage.getDropdownOptions(
      familyPage.relationshipDropdown
    )
    const genders = await familyPage.getDropdownOptions(
      familyPage.genderDropdown
    )
    expect(relationships).toContain(RELATIONSHIP_NAME)
    expect(genders).toContain(GENDER_NAME)

    const firstName = `E2E${Date.now()}`
    await familyPage.fillForm({
      firstName,
      lastName: 'Original',
      relationship: relationships[0],
      gender: genders[0],
    })
    await familyPage.submitForm()

    const members = await fineractApi.getClientFamilyMembers(client.resourceId)
    const created = members.find(member => member?.firstName === firstName)
    cleanupGuard.register(`familyMember:${created.id}`, async () => {
      await fineractApi.deleteClientFamilyMember(client.resourceId, created.id)
    })

    await familyPage.openEditForm(firstName)
    await familyPage.lastNameInput.fill('Updated')
    await familyPage.submitForm()

    const updated = await fineractApi.getClientFamilyMembers(client.resourceId)
    expect(updated.find(member => member?.id === created.id)?.lastName).toBe(
      'Updated'
    )
  })

  test('deletes a family member through the confirm dialog', async ({
    page,
    fineractApi,
    apiSetup,
    cleanupGuard,
  }) => {
    const client = await createActiveTestClient(apiSetup, cleanupGuard)

    const familyPage = new FamilyMembersPage(page, client.resourceId)
    await familyPage.openAddForm()

    const relationships = await familyPage.getDropdownOptions(
      familyPage.relationshipDropdown
    )
    const genders = await familyPage.getDropdownOptions(
      familyPage.genderDropdown
    )
    expect(relationships).toContain(RELATIONSHIP_NAME)
    expect(genders).toContain(GENDER_NAME)

    const firstName = `E2E${Date.now()}`
    await familyPage.fillForm({
      firstName,
      lastName: 'Removable',
      relationship: relationships[0],
      gender: genders[0],
    })
    await familyPage.submitForm()

    await expect(familyPage.memberPanelByName(firstName)).toBeVisible({
      timeout: 30000,
    })
    await familyPage.deleteMember(firstName)

    await expect
      .poll(
        async () => {
          const members = await fineractApi.getClientFamilyMembers(
            client.resourceId
          )
          return members.some(member => member?.firstName === firstName)
        },
        { timeout: 30000 }
      )
      .toBe(false)
  })
})
