/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { AxiosError, AxiosHeaders } from 'axios'
import { describe, expect, it } from 'vitest'
import {
  getTenantErrorStatus,
  tenantManagementErrorCode,
  tenantManagementErrorKey,
  tenantManagementErrorMessage,
} from '../tenantErrors'

const axiosError = (status: number, data: unknown) =>
  new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
    status,
    statusText: '',
    headers: new AxiosHeaders(),
    config: { headers: new AxiosHeaders() },
    data,
  })

describe('tenantErrors', () => {
  it('extracts nested user message and globalisation code first', () => {
    const err = axiosError(400, {
      defaultUserMessage: 'outer message',
      errors: [
        {
          defaultUserMessage: 'inner message',
          userMessageGlobalisationCode: 'error.msg.tenant.bad.password',
        },
      ],
    })
    expect(getTenantErrorStatus(err)).toBe(400)
    expect(tenantManagementErrorMessage(err)).toBe('inner message')
    expect(tenantManagementErrorCode(err)).toBe('error.msg.tenant.bad.password')
  })

  it('maps statuses to fallback translation keys', () => {
    expect(tenantManagementErrorKey(401)).toBe('unauthorized')
    expect(tenantManagementErrorKey(404)).toBe('notAvailable')
    expect(tenantManagementErrorKey(500)).toBe('unknown')
    expect(tenantManagementErrorKey(undefined)).toBe('unknown')
  })
})
