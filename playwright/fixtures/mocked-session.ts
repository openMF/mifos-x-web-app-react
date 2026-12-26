/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { Page, Request, Route } from '@playwright/test'

/**
 * Helpers for specs of the `mocked` project: a signed-in session without
 * a login, and Fineract answers without a Fineract.
 *
 * React only. The Angular suite seeds its session in another way, so a
 * spec that uses this file is not shared with openMF/web-app.
 */

/** Matches every call the app makes to Fineract, whatever the host. */
export const FINERACT_API = '**/fineract-provider/api/**'

export interface MockedSession {
  username?: string
  officeId?: number
  officeName?: string
  /** Fineract permission codes. Default: `ALL_FUNCTIONS`. */
  permissions?: string[]
}

/**
 * Puts a signed-in user into localStorage before the app starts, the
 * same keys the app writes after a real login. No request is made with
 * the token, because `mockFineract` answers every call.
 *
 * Call it before the first `page.goto`.
 */
export async function seedMockedSession(
  page: Page,
  session: MockedSession = {}
): Promise<void> {
  const user = {
    userId: 1,
    username: session.username ?? 'mifos',
    officeId: session.officeId ?? 1,
    officeName: session.officeName ?? 'Head Office',
    roles: [{ id: 1, name: 'Super user', description: '', disabled: false }],
    permissions: session.permissions ?? ['ALL_FUNCTIONS'],
  }
  await page.addInitScript(seed => {
    localStorage.setItem('mifosToken', btoa(`${seed.username}:not-a-password`))
    localStorage.setItem('mifosTenant', 'default')
    localStorage.setItem('mifosLanguage', 'en-US')
    localStorage.setItem('mifosUser', JSON.stringify(seed))
    localStorage.setItem('mifosUserDetails', JSON.stringify(seed))
  }, user)
}

export type MockAnswer =
  | { status?: number; json: unknown }
  | { status: number; json?: unknown }

export interface MockRoute {
  /** HTTP method. Default: `GET`. */
  method?: string
  /**
   * Path after `/api`, with or without the version: `/v1/clients/7` and
   * `/clients/7` are the same. A string must match the whole path (the
   * query string is ignored); a RegExp is tested against the path
   * without the version.
   */
  path: string | RegExp
  /** The answer, or a function that builds it from the request. */
  answer: MockAnswer | ((request: Request) => MockAnswer | Promise<MockAnswer>)
}

export interface MockedFineract {
  /** Every Fineract request the page made, in order. */
  requests: Request[]
  /** Requests no route matched. A spec should end with none. */
  unmatched: string[]
  /** The requests of one method and path. */
  calls(method: string, path: string | RegExp): Request[]
}

const stripVersion = (pathname: string): string =>
  pathname.replace(/^.*\/fineract-provider\/api/, '').replace(/^\/v\d+/, '')

const matches = (route: MockRoute, method: string, path: string): boolean => {
  if ((route.method ?? 'GET').toUpperCase() !== method) return false
  if (typeof route.path === 'string') {
    return route.path.replace(/^\/v\d+/, '') === path
  }
  return route.path.test(path)
}

/**
 * Answers every Fineract call of the page from `routes`. The first
 * route that matches wins, so put the specific ones first. A call no
 * route matches gets a 404 and is listed in `unmatched`; it never
 * reaches the network.
 *
 * Call it before the first `page.goto`.
 */
export async function mockFineract(
  page: Page,
  routes: MockRoute[]
): Promise<MockedFineract> {
  const requests: Request[] = []
  const unmatched: string[] = []

  await page.route(FINERACT_API, async (route: Route) => {
    const request = route.request()
    const method = request.method().toUpperCase()
    const path = stripVersion(new URL(request.url()).pathname)
    requests.push(request)

    const found = routes.find(candidate => matches(candidate, method, path))
    if (!found) {
      unmatched.push(`${method} ${path}`)
      await route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({
          defaultUserMessage: `No mocked answer for ${method} ${path}`,
        }),
      })
      return
    }

    const answer =
      typeof found.answer === 'function'
        ? await found.answer(request)
        : found.answer
    await route.fulfill({
      status: answer.status ?? 200,
      contentType: 'application/json',
      body: JSON.stringify(answer.json ?? {}),
    })
  })

  return {
    requests,
    unmatched,
    calls: (method, path) =>
      requests.filter(request =>
        matches(
          { method, path, answer: { status: 200 } },
          request.method().toUpperCase(),
          stripVersion(new URL(request.url()).pathname)
        )
      ),
  }
}
