/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import axios from 'axios'

import { envConfig } from '@/lib/env-config'
import { getServerUrl } from '@/lib/http-client'

export type FineractVersion = { version: string; hash: string }

/** What the sign-in page shows about the server it would sign in to. */
export interface ConnectionStatus {
  reachable: boolean
  /** Null when the server did not say, for instance while it is down. */
  fineract: FineractVersion | null
}

/** Long enough for a slow server, short enough not to leave the page guessing. */
const CHECK_TIMEOUT = 5000

/**
 * Fineract version and commit hash from the actuator info endpoint, which is
 * outside /api. The version is kept whole, since splitting "1.16.0-SNAPSHOT"
 * on "-" would show "SNAPSHOT" as the hash.
 *
 * Asks the server the app is using unless another one is given, as on the
 * sign-in page, where the chosen server is not stored until sign-in.
 */
export const fetchFineractVersion = async (
  server: string = getServerUrl(),
  timeout?: number
): Promise<FineractVersion> => {
  // Under the same prefix as the API (FINERACT_API_PROVIDER), so a server that
  // serves Fineract somewhere other than /fineract-provider is still found.
  const provider = envConfig.apiProvider.replace(/\/+$/, '')
  const res = await axios.get(`${server}${provider}/actuator/info`, {
    timeout,
  })
  // Fineract answers with JSON. A page instead (the web app's own index.html,
  // when this origin does not pass the path on to Fineract) is not an answer
  // from Fineract, so it says nothing about whether Fineract is up.
  if (res.data === null || typeof res.data !== 'object') {
    throw new Error('The actuator info answer did not come from Fineract')
  }
  const git = res.data.git
  const commit = git?.commit?.id
  return {
    version: git?.build?.version ?? '',
    hash: commit?.abbrev ?? (typeof commit === 'string' ? commit : ''),
  }
}

/**
 * Whether the server answers, and its version when it says. A 4xx answer
 * still comes from a running server; no answer, a 5xx, or a page that is not
 * from Fineract means it is not reachable there.
 */
export const checkConnection = async (
  server: string
): Promise<ConnectionStatus> => {
  try {
    return {
      reachable: true,
      fineract: await fetchFineractVersion(server, CHECK_TIMEOUT),
    }
  } catch (e) {
    const status = axios.isAxiosError(e) ? e.response?.status : undefined
    return { reachable: status != null && status < 500, fineract: null }
  }
}
