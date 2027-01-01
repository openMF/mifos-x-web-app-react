/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import { connectionProbeVerdict } from '../connectionProbeVerdict'

describe('connectionProbeVerdict', () => {
  it('reports unreachable server as an error for both create and edit', () => {
    const probe = {
      reachable: false,
      serverReachable: false,
      credentialsAccepted: false,
      schemaPresent: false,
    }
    expect(connectionProbeVerdict(probe, false)).toEqual({
      key: 'serverUnreachable',
      tone: 'error',
    })
    expect(connectionProbeVerdict(probe, true)).toEqual({
      key: 'serverUnreachable',
      tone: 'error',
    })
  })

  it('reports rejected credentials as an error', () => {
    const probe = {
      reachable: false,
      serverReachable: true,
      credentialsAccepted: false,
      schemaPresent: false,
    }
    expect(connectionProbeVerdict(probe, false)).toEqual({
      key: 'credentialsRefused',
      tone: 'error',
    })
  })

  it('treats missing database as success on create and error on edit', () => {
    const probe = {
      reachable: false,
      serverReachable: true,
      credentialsAccepted: true,
      schemaPresent: false,
    }
    expect(connectionProbeVerdict(probe, false)).toEqual({
      key: 'willBeCreated',
      tone: 'success',
    })
    expect(connectionProbeVerdict(probe, true)).toEqual({
      key: 'existingMissing',
      tone: 'error',
    })
  })

  it('treats existing database as success on both create and edit', () => {
    const probe = {
      reachable: true,
      serverReachable: true,
      credentialsAccepted: true,
      schemaPresent: true,
    }
    expect(connectionProbeVerdict(probe, false)).toEqual({
      key: 'existingWillBeReused',
      tone: 'success',
    })
    expect(connectionProbeVerdict(probe, true)).toEqual({
      key: 'existingAnswered',
      tone: 'success',
    })
  })
})
