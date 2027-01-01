/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * Parses a JSON response body while turning decimal, scientific-notation, and
 * unsafe-integer numeric tokens into strings before `JSON.parse` can round them.
 * Quoted strings are left untouched.
 */
export function parseExactJson<T>(text: string): T {
  return JSON.parse(
    text.replace(
      /("(?:[^"\\]|\\.)*")|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g,
      (token, quoted: string | undefined) =>
        quoted ||
        (/[.eE]/.test(token) || !Number.isSafeInteger(Number(token))
          ? JSON.stringify(token)
          : token)
    )
  ) as T
}
