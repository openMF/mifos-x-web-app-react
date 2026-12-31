/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * Runs a pattern against a value. Resolves to whether it matched, or to
 * undefined when that could not be found out in time, in which case the
 * caller leaves the check to the server.
 */
export type RegexRunner = (
  pattern: string,
  value: string
) => Promise<boolean | undefined>

/** How long a loaded worker may spend on one test */
export const REGEX_DEADLINE_MS = 250
/** How long the worker may take to load, which is slow on a cold dev server */
export const REGEX_WORKER_START_MS = 5000

/**
 * Tests a configured pattern in a Web Worker with a deadline. A pattern set
 * in Fineract's configuration can backtrack for seconds on some inputs (for
 * example `^([a-z]+ ?)*$` against `aaaaaaaaaaaaaaaaaaaaaaa!`), and a regex
 * cannot be interrupted on the page's own thread. In the worker it can: the
 * worker is stopped when the deadline passes. Without Worker support, or if
 * the worker fails, the result is undefined.
 */
export const runRegexInWorker: RegexRunner = (pattern, value) =>
  new Promise(resolve => {
    if (typeof Worker === 'undefined') {
      resolve(undefined)
      return
    }

    let worker: Worker
    try {
      worker = new Worker(new URL('./regex-check.worker.ts', import.meta.url), {
        type: 'module',
      })
    } catch {
      resolve(undefined)
      return
    }

    let timer = setTimeout(() => finish(undefined), REGEX_WORKER_START_MS)
    const finish = (result: boolean | undefined) => {
      clearTimeout(timer)
      worker.terminate()
      resolve(result)
    }

    worker.onmessage = (
      event: MessageEvent<{ ready?: boolean; matches?: boolean | null }>
    ) => {
      if (event.data.ready) {
        clearTimeout(timer)
        timer = setTimeout(() => finish(undefined), REGEX_DEADLINE_MS)
        worker.postMessage({ pattern, value })
        return
      }
      finish(
        typeof event.data.matches === 'boolean' ? event.data.matches : undefined
      )
    }
    worker.onerror = () => finish(undefined)
  })
