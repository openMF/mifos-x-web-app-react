/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { GROUP_VIEW_SELECTORS } from '../../config/selectors'
import { ROUTES } from '../../config/routes'

/**
 * The group page on its General tab. Public methods match the Angular
 * `GroupViewPage` in `openMF/web-app`.
 */
export class GroupViewPage extends BasePage {
  readonly url: string

  constructor(
    page: Page,
    private readonly groupId: number
  ) {
    super(page)
    this.url = ROUTES.groupView(groupId)
  }

  get actionsMenuButton(): Locator {
    return this.page.locator(GROUP_VIEW_SELECTORS.actionsMenuButton).first()
  }

  get groupNameHeading(): Locator {
    return this.page.locator(GROUP_VIEW_SELECTORS.groupNameHeading)
  }

  get clientMembersTable(): Locator {
    return this.page.locator(GROUP_VIEW_SELECTORS.clientMembersTable)
  }

  get clientMembersRows(): Locator {
    return this.clientMembersTable.locator(
      GROUP_VIEW_SELECTORS.clientMembersRow
    )
  }

  memberRowByName(displayName: string): Locator {
    return this.clientMembersRows.filter({ hasText: displayName }).first()
  }

  /**
   * The heading shows the section title until the group is loaded, and
   * until then the menu entries have no group id in their links. So
   * this waits for the group name.
   */
  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(`/groups/${this.groupId}/general`)
    )
    await this.waitForVisible(this.groupNameHeading, 30000)
    await expect(this.groupNameHeading).not.toHaveText(
      GROUP_VIEW_SELECTORS.headingWhileLoading,
      { timeout: 30000 }
    )
  }

  async reload(): Promise<void> {
    await this.page.reload()
    await this.waitForLoad()
  }

  async openActionsMenu(): Promise<void> {
    await this.actionsMenuButton.click()
    await this.page
      .getByRole('menu')
      .first()
      .waitFor({ state: 'visible', timeout: 15000 })
  }

  /** An open menu takes the next click anywhere on the page. */
  async closeActionsMenu(): Promise<void> {
    await this.page.keyboard.press('Escape')
    await this.page
      .getByRole('menu')
      .first()
      .waitFor({ state: 'hidden', timeout: 15000 })
  }

  /** True while the menu offers "Activate". Leaves the menu closed. */
  async isPending(): Promise<boolean> {
    await this.openActionsMenu()
    const activate = this.page.getByRole('menuitem', {
      name: GROUP_VIEW_SELECTORS.activateMenuItem,
      exact: true,
    })
    const pending = (await activate.count()) > 0
    await this.closeActionsMenu()
    return pending
  }

  /** Opens Manage Members through the menu, so the menu entry is covered. */
  async openManageMembers(): Promise<void> {
    await this.openActionsMenu()
    await this.page
      .getByRole('menuitem', {
        name: GROUP_VIEW_SELECTORS.manageMembersMenuItem,
        exact: true,
      })
      .click()
    await this.page.waitForURL(/\/groups\/\d+\/actions\/manage-members/, {
      timeout: 30000,
    })
  }

  /** Names of the listed client members, empty for a group with none. */
  async getMemberNames(): Promise<string[]> {
    const cells = await this.clientMembersRows
      .locator('td:first-child')
      .allTextContents()
    return cells.map(text => text.trim()).filter(text => text.length > 0)
  }
}
