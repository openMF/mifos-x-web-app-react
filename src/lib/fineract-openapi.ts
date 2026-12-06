/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
//This file has the configuration for base url for fineract using openapi generator

import { Configuration } from '@/fineract-api'
import { getAllHeaders, getRequestBaseUrl } from '@/lib/http-client'
import { isSecureUrl } from '@/lib/secure-url'

export const getConfiguration = () => {
  const configuration = new Configuration()

  // The generated clients read basePath and baseOptions on every request.
  // Most pages build their client once, when the module loads, and every
  // route is imported before sign-in; reading them here keeps those clients
  // on the current server, credential and tenant instead of whatever existed
  // at load time.
  Object.defineProperty(configuration, 'basePath', { get: getRequestBaseUrl })
  Object.defineProperty(configuration, 'baseOptions', {
    get: () => {
      const headers = getAllHeaders()
      // The server chosen at sign-in can be one the startup configuration
      // check never saw, so a bearer token is refused here as in axios.ts.
      if (
        headers.Authorization?.startsWith('Bearer ') &&
        !isSecureUrl(getRequestBaseUrl())
      ) {
        throw new Error(
          'Refusing to send an OIDC bearer token to a non-https Fineract URL.'
        )
      }
      return { headers, withCredentials: true }
    },
  })

  return configuration
}
