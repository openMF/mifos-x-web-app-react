/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { resolveDefaultOfficeId } from '../factories/_shared'
import { createTestGroup } from '../factories/group.factory'
import { expect, test } from '../fixtures/test-fixtures'
import { LoginPage } from '../pages/login.page'
import { generateE2EName } from '../utils/naming'

/**
 * MXWAR-345: Add Group and Manage Groups on a center, against a live
 * Fineract, so the request bodies are checked by the server itself.
 */
test.describe('Groups of a center', () => {
  test.skip(
    !!process.env.SKIP_BACKEND_TESTS,
    'Skipping backend-dependent test (SKIP_BACKEND_TESTS set).'
  )

  test('adds a new group, then adds and removes an existing one', async ({
    page,
    fineractApi,
    apiSetup,
    cleanupGuard,
  }) => {
    const officeId = await resolveDefaultOfficeId(apiSetup)
    const centerName = generateE2EName('center')
    const { resourceId: centerId } = await fineractApi.createCenter({
      officeId,
      name: centerName,
      active: false,
      submittedOnDate: '01 January 2024',
      dateFormat: 'dd MMMM yyyy',
      locale: 'en',
    })
    // Registered first, so it runs after the groups are gone.
    cleanupGuard.register(`center:${centerId}`, async () => {
      await fineractApi.deleteCenter(centerId)
    })
    // Runs before the center delete and takes any group a failed run left in it.
    cleanupGuard.register(`center-members:${centerId}`, async () => {
      for (const group of await fineractApi.getCenterGroupMembers(centerId)) {
        await fineractApi.deleteGroup(group.id)
      }
    })
    const existing = await createTestGroup(apiSetup, cleanupGuard, {
      officeId,
    })

    const memberIds = async () =>
      (await fineractApi.getCenterGroupMembers(centerId)).map(group => group.id)

    const loginPage = new LoginPage(page)
    await loginPage.navigate()
    await loginPage.loginAndWaitForDashboard('mifos', 'password')

    // Add Group: the new group is created inside the center.
    await page.goto(`/centers/${centerId}/general`)
    // Scoped to the center's own header: the top bar has menus too, and they
    // are there before the center has loaded.
    await page
      .locator('div.justify-between')
      .filter({ hasText: `Center Name : ${centerName}` })
      .locator('[aria-haspopup="menu"]')
      .click()
    await page.getByRole('menuitem', { name: 'Add Group' }).click()
    await expect(page).toHaveURL(`/groups/create?centerId=${centerId}`)
    await expect(page.getByLabel('Center', { exact: true })).toHaveValue(
      centerName
    )
    const office = page.getByRole('combobox', { name: 'Office*' })
    await expect(office).toBeDisabled()
    await expect(office).toContainText('Head Office')

    const newName = generateE2EName('group')
    await page.locator('form').getByRole('textbox').first().fill(newName)
    await page.locator('form input[type="date"]').fill('2026-01-01')
    await page.getByRole('button', { name: 'Submit' }).click()
    await expect(page).toHaveURL(/\/groups\/\d+\/general$/)
    const createdId = Number(page.url().match(/groups\/(\d+)/)?.[1])
    cleanupGuard.register(`group:${createdId}`, async () => {
      await fineractApi.deleteGroup(createdId)
    })
    expect(await memberIds()).toEqual([createdId])

    // Manage Groups: associate the group that had no center.
    await page.goto(`/centers/${centerId}/actions/manage-groups`)
    await expect(page.getByText(newName)).toBeVisible()
    await page.getByLabel('Group', { exact: true }).fill(existing.displayName)
    await page
      .getByRole('button', { name: existing.displayName })
      .first()
      .click()
    await page.getByRole('button', { name: 'Add group to center' }).click()
    await expect(
      page.getByRole('button', {
        name: `Remove ${existing.displayName} from center`,
      })
    ).toBeVisible()
    expect(await memberIds()).toContain(existing.resourceId)

    // Then disassociate both, which also lets the cleanup delete them.
    page.on('dialog', dialog => void dialog.accept())
    for (const name of [existing.displayName, newName]) {
      const remove = page.getByRole('button', {
        name: `Remove ${name} from center`,
      })
      await remove.click()
      await expect(remove).toHaveCount(0)
    }
    await expect(page.getByText('No groups in this center yet.')).toBeVisible()
    expect(await memberIds()).toEqual([])
  })
})
