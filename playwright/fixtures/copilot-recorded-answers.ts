/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { Page } from '@playwright/test'

/**
 * The file the app reads its deployment settings from, before it
 * starts (see `index.html`).
 */
const ENV_FILE = '**/assets/env.js'

/**
 * Switches the Copilot on, with recorded answers, for one page.
 *
 * The Copilot is off unless the deployment turns it on and names a
 * gateway. This serves the app's own `env.js` with two more settings:
 * the Copilot on, and the gateway set to the word `mock`. With that
 * word the app answers from the recordings it ships
 * (`src/lib/copilot/recordings.ts`), so no gateway, no model and no
 * Fineract is called.
 *
 * Call it before the first `page.goto`.
 */
export async function enableCopilotWithRecordedAnswers(
  page: Page
): Promise<void> {
  await page.route(ENV_FILE, async route => {
    const response = await route.fetch()
    const settings = [
      'window.__env = window.__env || {}',
      "window.__env.MIFOS_ENABLE_COPILOT = 'true'",
      "window.__env.MIFOS_COPILOT_MCP_BASE_URL = 'mock'",
    ]
    await route.fulfill({
      response,
      body: `${await response.text()}\n;${settings.join('\n;')}\n`,
    })
  })
}
