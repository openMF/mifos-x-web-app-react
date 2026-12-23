/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'

import {
  COPILOT_SELECTORS,
  type CopilotDisplayMode,
} from '../../config/selectors'

/**
 * The Copilot: the button in the corner of every signed-in page and the
 * panel it opens. Not a page of its own, so it has no URL; open any
 * signed-in page first.
 */
export class CopilotPanel {
  constructor(private readonly page: Page) {}

  /** The corner button, as it is named while the panel is closed. */
  get launcher(): Locator {
    return this.page.getByRole('button', {
      name: COPILOT_SELECTORS.launcherButton,
      exact: true,
    })
  }

  get panel(): Locator {
    return this.page.getByRole('dialog', {
      name: COPILOT_SELECTORS.panelName,
      exact: true,
    })
  }

  get messageInput(): Locator {
    return this.panel.getByRole('textbox', {
      name: COPILOT_SELECTORS.messageInput,
      exact: true,
    })
  }

  /** The questions and answers. Not there before the first question. */
  get conversation(): Locator {
    return this.panel.getByRole(COPILOT_SELECTORS.conversationRole)
  }

  /** Why a message was not sent, shown above the input. */
  get refusal(): Locator {
    return this.panel.getByRole(COPILOT_SELECTORS.refusalRole)
  }

  /** Copy, under the answer on screen. There once the answer is finished. */
  get copyButton(): Locator {
    return this.panel.getByRole('button', {
      name: COPILOT_SELECTORS.copyButton,
      exact: true,
    })
  }

  /** What the copy button is named for two seconds after a copy. */
  get copiedButton(): Locator {
    return this.panel.getByRole('button', {
      name: COPILOT_SELECTORS.copiedButton,
      exact: true,
    })
  }

  get askAgainButton(): Locator {
    return this.panel.getByRole('button', {
      name: COPILOT_SELECTORS.askAgainButton,
      exact: true,
    })
  }

  /** A question in the conversation. */
  question(text: string): Locator {
    return this.conversation.getByText(text)
  }

  /**
   * "2 of 2" under a question that was asked again. Every answer keeps
   * its own copy and only the one on screen is visible.
   */
  answerPage(current: number, total: number): Locator {
    return this.conversation
      .getByText(COPILOT_SELECTORS.answerPage(current, total), { exact: true })
      .filter({ visible: true })
  }

  /** Opens the panel from the corner button. */
  async open(): Promise<void> {
    await this.launcher.click()
    await expect(this.panel).toBeVisible({ timeout: 30000 })
    await expect(this.messageInput).toBeVisible()
  }

  /** Types a message and sends it with Enter. */
  async ask(text: string): Promise<void> {
    await this.messageInput.fill(text)
    await this.messageInput.press('Enter')
  }

  /** Picks where the panel sits from its display menu. */
  async chooseDisplayMode(mode: CopilotDisplayMode): Promise<void> {
    await this.panel
      .getByRole('button', {
        name: COPILOT_SELECTORS.displayOptionsButton,
        exact: true,
      })
      .click()
    await this.page
      .getByRole('menuitemradio', {
        name: COPILOT_SELECTORS.displayModeOptions[mode],
        exact: true,
      })
      .click()
    await this.expectDisplayMode(mode)
  }

  async expectDisplayMode(mode: CopilotDisplayMode): Promise<void> {
    await expect(this.panel).toHaveAttribute(
      COPILOT_SELECTORS.displayModeAttribute,
      mode
    )
  }

  /** The words of the answers that are shown in bold. */
  get answerEmphasis(): Locator {
    return this.conversation.locator(COPILOT_SELECTORS.answerEmphasis)
  }

  /** The paragraphs of the answers that have words in bold. */
  get answerWithEmphasis(): Locator {
    return this.conversation
      .getByRole('paragraph')
      .filter({ has: this.page.locator(COPILOT_SELECTORS.answerEmphasis) })
  }

  /** The text on the clipboard. Needs the clipboard-read permission. */
  async clipboardText(): Promise<string> {
    return this.page.evaluate(() => navigator.clipboard.readText())
  }
}
