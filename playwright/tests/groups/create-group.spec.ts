/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { test, expect } from '../../fixtures/test-fixtures'
import { generateE2EName } from '../../utils/naming'
import { CreateGroupPage } from '../../pages/groups/create-group.page'

/**
 * Create a group. This is the React version of
 * `playwright/tests/groups/create-group.spec.ts` in `openMF/web-app`.
 *
 * Left out, because this form has no client member picker:
 *  - "creates an active group with a client member @smoke": no way to
 *    add the member. What is left of it without the member is here as
 *    "creates a pending group" and "creates an active group".
 *  - "stages and unstages a client member before submitting": no picker.
 *
 * Added, with the defects of the form they show:
 *  - "creates a pending group": passes.
 *  - "stores the submitted on date and the external id typed into the
 *    form", failing: the form sends only the name, the office and
 *    `active`. Fineract stores today as the submitted on date and no
 *    external id. The staff is left out of the request the same way.
 *  - "creates an active group", failing: the activation date is not
 *    sent either, and Fineract refuses an active group without one.
 *  - "the active checkbox can be ticked with a click", failing: the
 *    checkbox cannot be clicked. `CreateGroupPage.setActive` switches
 *    it with the keyboard.
 */

const SEEDED_HEAD_OFFICE = 'Head Office'
const SUBMITTED_ON_DATE = '01 January 2024'
// On or after the submitted on date.
const ACTIVATION_DATE = '02 January 2024'

test.describe('Groups · Create', () => {
  test('creates a pending group', async ({
    page,
    fineractApi,
    cleanupGuard,
  }) => {
    const groupName = generateE2EName('group')

    const createPage = new CreateGroupPage(page)
    await createPage.navigate()
    await createPage.waitForLoad()

    await createPage.fillName(groupName)
    await createPage.selectOffice(SEEDED_HEAD_OFFICE)
    await createPage.fillSubmittedOnDate(SUBMITTED_ON_DATE)

    const groupId = await createPage.submit()
    cleanupGuard.register(`group:${groupId}`, async () => {
      await fineractApi.deleteGroup(groupId)
    })

    const group = await fineractApi.getGroup(groupId)
    expect(group.name).toBe(groupName)
    expect(group.officeName).toBe(SEEDED_HEAD_OFFICE)
    expect(group.status?.value).toBe('Pending')
  })

  test('stores the submitted on date and the external id typed into the form', async ({
    page,
    fineractApi,
    cleanupGuard,
  }) => {
    const groupName = generateE2EName('group')
    const externalId = generateE2EName('groupExt')

    const createPage = new CreateGroupPage(page)
    await createPage.navigate()
    await createPage.waitForLoad()

    await createPage.fillName(groupName)
    await createPage.selectOffice(SEEDED_HEAD_OFFICE)
    await createPage.fillSubmittedOnDate(SUBMITTED_ON_DATE)
    await createPage.fillExternalId(externalId)

    const groupId = await createPage.submit()
    cleanupGuard.register(`group:${groupId}`, async () => {
      await fineractApi.deleteGroup(groupId)
    })

    const group = await fineractApi.getGroup(groupId)
    expect(group.name).toBe(groupName)

    test.fail(
      true,
      'MXWAR-82: The create group form sends POST /groups with {"name", "officeId", "active"} only. The Submitted On date and the External Id typed into the form are not in the request, so Fineract answers 200 and stores today as the submitted on date and no external id.'
    )
    expect(group.timeline?.submittedOnDate).toEqual([2024, 1, 1])
    expect(group.externalId).toBe(externalId)
  })

  test('creates an active group', async ({ page, fineractApi }) => {
    const groupName = generateE2EName('group')

    const createPage = new CreateGroupPage(page)
    await createPage.navigate()
    await createPage.waitForLoad()

    await createPage.fillName(groupName)
    await createPage.selectOffice(SEEDED_HEAD_OFFICE)
    await createPage.fillSubmittedOnDate(SUBMITTED_ON_DATE)
    await createPage.setActive(true)
    await createPage.fillActivationDate(ACTIVATION_DATE)

    const answer = await createPage.submitAndReadAnswer()

    test.fail(
      true,
      'MXWAR-332: The create group form sends POST /groups with {"name", "officeId", "active": true} and no activation date. Fineract answers 400, "The parameter `activationDate` is mandatory.", and the page shows the browser alert "Failed to create group".'
    )
    expect(
      answer.status,
      `POST /groups ${answer.requestBody} was answered ${answer.status} ${answer.body}`
    ).toBe(200)
    expect(answer.groupId).toBeDefined()

    // Fineract deletes only pending groups, so this one stays.
    const group = await fineractApi.getGroup(answer.groupId as number)
    expect(group.name).toBe(groupName)
    expect(group.status?.value).toBe('Active')
    expect(group.activationDate).toEqual([2024, 1, 2])
  })

  test('adds and removes the activation date control with the active checkbox', async ({
    page,
  }) => {
    // The activation date input is rendered only while Active is
    // ticked. Both directions matter: after the untick the input must
    // be gone, not only hidden.
    const createPage = new CreateGroupPage(page)
    await createPage.navigate()
    await createPage.waitForLoad()

    // Absent, not hidden, before the box is ticked.
    await expect(createPage.activationDateInput).toHaveCount(0)

    await createPage.setActive(true)
    await expect(createPage.activationDateInput).toBeVisible()

    await createPage.setActive(false)
    await expect(createPage.activationDateInput).toHaveCount(0)
  })

  // Workaround: `CreateGroupPage.setActive` presses Space on the
  // checkbox instead of clicking it.
  test('the active checkbox can be ticked with a click', async ({ page }) => {
    const createPage = new CreateGroupPage(page)
    await createPage.navigate()
    await createPage.waitForLoad()

    test.fail(
      true,
      'MXWAR-332: The Active checkbox of the create group form is rendered with no size and its label is not connected to it, so it can be reached with the keyboard only.'
    )
    await expect(createPage.activeCheckbox).toBeVisible()
    await createPage.activeCheckbox.click()
    await expect(createPage.activationDateInput).toBeVisible()
  })
})
