/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page, Response } from '@playwright/test'
import { BasePage } from '../BasePage'
import { MANAGE_GROUP_MEMBERS_SELECTORS } from '../../config/selectors'
import { ROUTES } from '../../config/routes'

/** Action name as it appears in the group menu. */
export const MANAGE_MEMBERS_ACTION = 'Manage Members'

/**
 * The Manage Members screen of a group. Public methods match the Angular
 * `ManageGroupMembersPage` in `openMF/web-app`.
 *
 * As in web-app, `associateClient` and `removeMember` reload before they
 * check the list, so what they check is what the server has stored.
 * Before the reload they check that Fineract took the command.
 */
export class ManageGroupMembersPage extends BasePage {
  readonly url: string

  constructor(
    page: Page,
    private readonly groupId: number
  ) {
    super(page)
    this.url = ROUTES.groupAction(groupId, MANAGE_MEMBERS_ACTION)
  }

  get clientSearchInput(): Locator {
    return this.page.getByPlaceholder(
      MANAGE_GROUP_MEMBERS_SELECTORS.clientSearchInput
    )
  }

  get addClientButton(): Locator {
    return this.page.getByRole('button', {
      name: MANAGE_GROUP_MEMBERS_SELECTORS.addClientButton,
      exact: true,
    })
  }

  get memberItems(): Locator {
    return this.page.locator(MANAGE_GROUP_MEMBERS_SELECTORS.memberItem)
  }

  memberByName(displayName: string): Locator {
    return this.memberItems.filter({ hasText: displayName }).first()
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(`/groups/${this.groupId}/actions/manage-members`)
    )
    await this.waitForVisible(this.clientSearchInput, 30000)
  }

  async reload(): Promise<void> {
    await this.page.reload()
    await this.waitForLoad()
  }

  /** Picks a client in the search results without adding it. */
  async chooseClient(displayName: string): Promise<void> {
    await this.clientSearchInput.fill(displayName)

    const option = this.page
      .locator(MANAGE_GROUP_MEMBERS_SELECTORS.clientOption)
      .filter({ hasText: displayName })
      .first()
    await option.waitFor({ state: 'visible', timeout: 30000 })
    await option.click()
    await expect(this.addClientButton).toBeEnabled({ timeout: 15000 })
  }

  /**
   * Adds the client picked with `chooseClient` and checks that Fineract
   * took the command.
   */
  async addChosenClient(): Promise<void> {
    const answered = this.groupCommandAnswered('associateClients')
    await this.addClientButton.click()
    await this.expectCommandAccepted(await answered)
  }

  async associateClient(displayName: string): Promise<void> {
    await this.chooseClient(displayName)
    await this.addChosenClient()

    await this.reload()
    await expect(this.memberByName(displayName)).toBeVisible({ timeout: 30000 })
  }

  /** Removes a member and accepts the browser confirm. */
  async removeMember(displayName: string): Promise<void> {
    const row = this.memberByName(displayName)
    await expect(row).toBeVisible({ timeout: 30000 })

    this.page.once('dialog', dialog => dialog.accept())
    const answered = this.groupCommandAnswered('disassociateClients')
    await row
      .getByRole('button', {
        name: MANAGE_GROUP_MEMBERS_SELECTORS.removeMemberButton,
        exact: true,
      })
      .click()
    await this.expectCommandAccepted(await answered)

    await this.reload()
    await expect(this.memberByName(displayName)).toBeHidden({ timeout: 30000 })
  }

  async getMemberCount(): Promise<number> {
    return this.memberItems.count()
  }

  /**
   * Fails when Fineract refused a group command. The screen shows no
   * message for a refusal, so without this a refused command is only
   * seen later, as a member list that did not change.
   */
  private async expectCommandAccepted(response: Response): Promise<void> {
    const url = new URL(response.url())
    expect(
      response.ok(),
      `POST ${url.pathname}${url.search} ${response.request().postData()} ` +
        `was answered ${response.status()} ${await response.text()}`
    ).toBe(true)
  }

  /**
   * Fineract's answer to a group command sent by this screen. A reload
   * right after the click could cancel the request, so the callers wait
   * for the answer first.
   */
  private groupCommandAnswered(command: string): Promise<Response> {
    return this.page.waitForResponse(
      response =>
        response.request().method() === 'POST' &&
        response.url().includes(`/groups/${this.groupId}?command=${command}`),
      { timeout: 30000 }
    )
  }
}
