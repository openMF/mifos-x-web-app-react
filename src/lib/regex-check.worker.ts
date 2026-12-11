/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * Tests one configured pattern against one value, away from the page, so a
 * pattern that backtracks for a long time cannot freeze it: the page stops
 * this worker when it runs past its deadline. See `regex-check.ts`.
 */

interface RegexCheckJob {
  pattern: string
  value: string
}

// Typed by hand: the app's TypeScript setup has no WebWorker library
const scope = self as unknown as {
  postMessage: (message: unknown) => void
  onmessage: ((event: MessageEvent<RegexCheckJob>) => void) | null
}

scope.onmessage = event => {
  const { pattern, value } = event.data
  let matches: boolean | null
  try {
    matches = new RegExp(pattern).test(value)
  } catch {
    matches = null
  }
  scope.postMessage({ matches })
}

// Tells the page the worker has loaded, so its deadline covers only the test
scope.postMessage({ ready: true })
