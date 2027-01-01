/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { TestConnectionResponse } from './tenantModel'

export type ConnectionVerdictTone = 'success' | 'error'

export type ConnectionVerdictKey =
  | 'serverUnreachable'
  | 'credentialsRefused'
  | 'existingAnswered'
  | 'existingWillBeReused'
  | 'existingMissing'
  | 'willBeCreated'

export interface ConnectionVerdict {
  key: ConnectionVerdictKey
  tone: ConnectionVerdictTone
}

/**
 * Interprets a database connection probe for either Create (`expectExisting = false`)
 * or Edit (`expectExisting = true`). A missing database is expected on Create
 * and an error on Edit.
 */
export function connectionProbeVerdict(
  probe: TestConnectionResponse,
  expectExisting: boolean
): ConnectionVerdict {
  if (!probe.serverReachable) {
    return { key: 'serverUnreachable', tone: 'error' }
  }
  if (!probe.credentialsAccepted) {
    return { key: 'credentialsRefused', tone: 'error' }
  }
  if (probe.schemaPresent) {
    return {
      key: expectExisting ? 'existingAnswered' : 'existingWillBeReused',
      tone: 'success',
    }
  }
  return expectExisting
    ? { key: 'existingMissing', tone: 'error' }
    : { key: 'willBeCreated', tone: 'success' }
}
