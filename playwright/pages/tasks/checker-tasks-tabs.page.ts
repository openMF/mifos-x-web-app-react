/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'

import {
  CHECKER_TASKS_TABS_SELECTORS,
  type CheckerTasksTab,
} from '../../config/selectors'

/**
 * The tab bar of Checker Inbox and Tasks. Every tab page has it, so the
 * tab page objects use it to know that their tab is the open one.
 */
export class CheckerTasksTabs {
  constructor(private readonly page: Page) {}

  get heading(): Locator {
    return this.page.getByRole('heading', {
      level: 1,
      name: CHECKER_TASKS_TABS_SELECTORS.heading,
    })
  }

  /** The link of one tab. The breadcrumb repeats the name as a disabled link. */
  tab(tab: CheckerTasksTab): Locator {
    return this.page.getByRole('link', {
      name: CHECKER_TASKS_TABS_SELECTORS.tabs[tab],
      exact: true,
      disabled: false,
    })
  }

  /** Waits until the page is shown with this tab as the open one. */
  async waitForActive(tab: CheckerTasksTab): Promise<void> {
    await expect(this.heading).toBeVisible({ timeout: 30000 })
    await expect(this.tab(tab)).toHaveAttribute('aria-current', 'page')
  }
}
