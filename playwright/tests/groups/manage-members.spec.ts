/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { test, expect } from '../../fixtures/test-fixtures'
import { createActiveTestClient } from '../../factories/client.factory'
import { createTestGroup } from '../../factories/group.factory'
import { GroupViewPage } from '../../pages/groups/group-view.page'
import { ManageGroupMembersPage } from '../../pages/groups/manage-group-members.page'

/**
 * Manage the client members of a group. This is the React version of
 * `playwright/tests/groups/manage-members.spec.ts` in `openMF/web-app`.
 *
 * No web-app test is left out. The test bodies are the same as in
 * web-app, with two differences. Three of them are marked `test.fail()`
 * for the defect below, right before the step that sends the command.
 * And "persists the association ..." adds the client with
 * `addChosenClient()`, where web-app clicks the add button: that method
 * also checks Fineract's answer, so the test fails on the refused
 * request and not after a wait for a member that cannot come. When the
 * defect is fixed those tests pass, Playwright reports that as a
 * failure, and the marks can go. The web-app file can then replace
 * this one and go on the shared list.
 *
 * The defect: the screen sends the client as `{ "clients": {} }` with
 * both `associateClients` and `disassociateClients`. Fineract takes
 * `{ "clientMembers": [id] }` and answers 400, "The parameter clients
 * is not supported". The screen shows no error and the list stays as
 * it was.
 */
const MEMBERS_REQUEST_DEFECT =
  'MXWAR-497: Manage Members sends POST /groups/:id?command=associateClients (and disassociateClients) with { "clients": {} } where Fineract takes { "clientMembers": [id] }. Fineract answers 400, "The parameter clients is not supported", and the screen shows no error.'

test.describe('Groups · Manage members', () => {
  test('associates a client with a group', async ({
    page,
    fineractApi,
    apiSetup,
    cleanupGuard,
  }) => {
    const client = await createActiveTestClient(apiSetup, cleanupGuard)
    const group = await createTestGroup(apiSetup, cleanupGuard)

    const membersPage = new ManageGroupMembersPage(page, group.resourceId)
    await membersPage.navigate()
    await membersPage.waitForLoad()

    test.fail(true, MEMBERS_REQUEST_DEFECT)
    await membersPage.associateClient(client.displayName)

    const members = await fineractApi.getGroupClientMembers(group.resourceId)
    expect(members.some(member => member?.id === client.resourceId)).toBe(true)
  })

  test('reaches manage members through the group actions menu', async ({
    page,
    apiSetup,
    cleanupGuard,
  }) => {
    // The menu item is the only thing proving this action is
    // reachable at all: the route works whether or not anything
    // links to it.
    const group = await createTestGroup(apiSetup, cleanupGuard)

    const viewPage = new GroupViewPage(page, group.resourceId)
    await viewPage.navigate()
    await viewPage.waitForLoad()

    await viewPage.openManageMembers()

    const membersPage = new ManageGroupMembersPage(page, group.resourceId)
    await membersPage.waitForLoad()
    await expect(membersPage.clientSearchInput).toBeVisible()
  })

  test('persists the association even though the list may not update in place', async ({
    page,
    fineractApi,
    apiSetup,
    cleanupGuard,
  }) => {
    // The stored state is checked strictly, the list before a reload is
    // only observed, and the list after a reload is checked strictly
    // again.
    const client = await createActiveTestClient(apiSetup, cleanupGuard)
    const group = await createTestGroup(apiSetup, cleanupGuard)

    const membersPage = new ManageGroupMembersPage(page, group.resourceId)
    await membersPage.navigate()
    await membersPage.waitForLoad()

    await membersPage.chooseClient(client.displayName)
    test.fail(true, MEMBERS_REQUEST_DEFECT)
    await membersPage.addChosenClient()

    // The write really did happen...
    await expect
      .poll(
        async () => {
          const members = await fineractApi.getGroupClientMembers(
            group.resourceId
          )
          return members.some(member => member?.id === client.resourceId)
        },
        { timeout: 30000 }
      )
      .toBe(true)

    // ...whatever the list shows before a reload. Recorded, not
    // asserted.
    const renderedBeforeReload = await membersPage
      .memberByName(client.displayName)
      .isVisible()
    test.info().annotations.push({
      type: 'observed',
      description: `member rendered without reload: ${renderedBeforeReload}`,
    })

    // After a reload the list must agree with the server.
    await membersPage.reload()
    await expect(membersPage.memberByName(client.displayName)).toBeVisible({
      timeout: 30000,
    })
  })

  test('disassociates a client through the confirm dialog', async ({
    page,
    fineractApi,
    apiSetup,
    cleanupGuard,
  }) => {
    const client = await createActiveTestClient(apiSetup, cleanupGuard)
    const group = await createTestGroup(apiSetup, cleanupGuard)

    // Arrange the membership over the API so the test spends its time
    // on the removal path rather than re-covering association.
    await fineractApi.executeGroupCommand(
      group.resourceId,
      'associateClients',
      {
        clientMembers: [client.resourceId],
      }
    )

    const membersPage = new ManageGroupMembersPage(page, group.resourceId)
    await membersPage.navigate()
    await membersPage.waitForLoad()
    await expect(membersPage.memberByName(client.displayName)).toBeVisible({
      timeout: 30000,
    })

    test.fail(true, MEMBERS_REQUEST_DEFECT)
    await membersPage.removeMember(client.displayName)

    await expect
      .poll(
        async () => {
          const members = await fineractApi.getGroupClientMembers(
            group.resourceId
          )
          return members.some(member => member?.id === client.resourceId)
        },
        { timeout: 30000 }
      )
      .toBe(false)
  })
})
