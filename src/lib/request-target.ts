/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { RawAxiosRequestConfig } from 'axios'
import { captureTarget, type RequestTarget } from '@/lib/http-client'

/**
 * Whether another tab has signed in to another server or tenant since
 * `target` was captured. Every request reads the server and tenant when it
 * is sent, so a page whose data came from `target` must not send a change,
 * or show a new read as its own, once this is true.
 */
export const signedInElsewhere = (target: RequestTarget): boolean => {
  const now = captureTarget()
  return now.server !== target.server || now.tenant !== target.tenant
}

/**
 * Options for a generated client's request that send it to `target`'s
 * tenant, whatever storage says by the time the client builds the request.
 *
 * The generated clients take their headers from getAllHeaders() while they
 * build each request (see getConfiguration), so another tab that signs in
 * to another tenant between a signedInElsewhere check and that moment would
 * otherwise move the request there. The client merges these headers last,
 * so the tenant given here wins. Their URL comes from the API URL the app
 * was built with (getApiBaseUrl), which storage can't change, so the tenant
 * is the part of the target that needs this. The credential is still read
 * when the request is built, so a sign-out or a renewed token in another
 * tab still applies.
 */
export const boundTo = (
  target: RequestTarget,
  options: RawAxiosRequestConfig = {}
): RawAxiosRequestConfig => ({
  ...options,
  headers: {
    ...(options.headers as Record<string, string> | undefined),
    'Fineract-Platform-TenantId': target.tenant,
  },
})
