/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getMock, postMock, currentServer } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
  currentServer: { value: 'https://fineract.example' },
}))

vi.mock('axios', () => ({
  default: {
    create: () => ({
      get: getMock,
      post: postMock,
      put: vi.fn(),
      delete: vi.fn(),
    }),
  },
}))

vi.mock('@/lib/env-config', () => ({
  envConfig: {
    apiUrl: 'https://fineract.example',
    apiProvider: '/fineract-provider',
    apiVersion: '/api',
    tenantId: 'default',
    tenantIds: '',
    enableTenantManagement: true,
  },
}))

vi.mock('@/lib/http-client', () => ({
  getServerUrl: () => currentServer.value,
  encodeBasicCredential: (u: string, p: string) =>
    Buffer.from(`${u}:${p}`, 'utf8').toString('base64'),
}))

import { changeTenantStatus, fetchAllTenants } from '../tenantManagementApi'
import {
  encodeMasterCredential,
  getMasterHeaders,
  isInsecureMasterTarget,
} from '../tenantMasterSession'
import { isValidTenantPort } from '../tenantModel'

const AUTH = {
  token: 'tok',
  baseUrl: 'https://fineract.example/fineract-provider/api/v1/admin/tenants',
}

describe('tenantManagementApi', () => {
  beforeEach(() => {
    currentServer.value = 'https://fineract.example'
    vi.clearAllMocks()
  })

  it('sends Basic master Authorization without Fineract-Platform-TenantId', () => {
    const token = encodeMasterCredential('master', 'päss€word')
    const headers = getMasterHeaders(token)
    expect(headers.Authorization).toBe(`Basic ${token}`)
    expect(headers['Fineract-Platform-TenantId']).toBeUndefined()
  })

  it('refuses to send the master credential when the active server changed', async () => {
    currentServer.value = 'https://other-server.example'

    await expect(
      changeTenantStatus(AUTH, 3, 'deactivate')
    ).rejects.toMatchObject({ name: 'MasterTargetChangedError' })
    expect(postMock).not.toHaveBeenCalled()
  })

  it('sends an empty JSON object body for status commands', async () => {
    postMock.mockResolvedValue({ data: { id: 3, status: 'INACTIVE' } })

    await changeTenantStatus(AUTH, 3, 'deactivate')

    expect(postMock).toHaveBeenCalledWith(
      `${AUTH.baseUrl}/3`,
      {},
      expect.objectContaining({
        params: { command: 'deactivate' },
        headers: expect.objectContaining({
          Authorization: 'Basic tok',
        }),
      })
    )
  })

  it('paginates through all pages of tenants', async () => {
    getMock
      .mockResolvedValueOnce({
        data: {
          pageItems: [{ id: 1, identifier: 'default' }],
          totalFilteredRecords: 2,
        },
      })
      .mockResolvedValueOnce({
        data: {
          pageItems: [{ id: 2, identifier: 'branch2' }],
          totalFilteredRecords: 2,
        },
      })

    const tenants = await fetchAllTenants(AUTH)

    expect(tenants).toHaveLength(2)
    expect(getMock).toHaveBeenCalledTimes(2)
    expect(getMock.mock.calls[0][1].params).toEqual({ offset: 0, limit: 200 })
    expect(getMock.mock.calls[1][1].params).toEqual({ offset: 1, limit: 200 })
  })

  it('flags non-HTTPS non-loopback targets as insecure', () => {
    expect(isInsecureMasterTarget('https://fineract.example/api')).toBe(false)
    expect(isInsecureMasterTarget('http://localhost:8080/api')).toBe(false)
    expect(isInsecureMasterTarget('http://127.0.0.1:8080/api')).toBe(false)
    expect(isInsecureMasterTarget('http://[::1]:8080/api')).toBe(false)
    expect(isInsecureMasterTarget('http://fineract.example/api')).toBe(true)
  })

  it('rejects exponent notation and out-of-range ports', () => {
    expect(isValidTenantPort('5432')).toBe(true)
    expect(isValidTenantPort('5e3')).toBe(false)
    expect(isValidTenantPort('5432.0')).toBe(false)
    expect(isValidTenantPort('0')).toBe(false)
    expect(isValidTenantPort('65536')).toBe(false)
  })
})
