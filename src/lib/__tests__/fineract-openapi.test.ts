/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'
import axios, { type InternalAxiosRequestConfig } from 'axios'

const originalAdapter = axios.defaults.adapter

afterEach(() => {
  axios.defaults.adapter = originalAdapter
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/**
 * An API client built before sign-in, as the pages build theirs, with the
 * requests it sends. Change `stored` to sign in or switch server.
 */
async function setup(apiUrl: string) {
  const stored: Record<string, string> = {}
  vi.resetModules()
  vi.stubGlobal('window', {
    __env: { FINERACT_API_URL: apiUrl },
    location: { origin: 'https://app.example.org' },
  })
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored[key] ?? null,
    setItem: () => {},
    removeItem: () => {},
  })
  const { getConfiguration } = await import('../fineract-openapi')
  const { OfficesApi } = await import('@/fineract-api')

  const sent: InternalAxiosRequestConfig[] = []
  axios.defaults.adapter = async config => {
    sent.push(config)
    return { data: [], status: 200, statusText: 'OK', headers: {}, config }
  }
  return { officesApi: new OfficesApi(getConfiguration()), sent, stored }
}

describe('getConfiguration', () => {
  // Importing the generated client (one ~5 MB module) can take several
  // seconds on a cold cache.
  it(
    'sends the credential and tenant of the current sign-in, not those at load time',
    {
      timeout: 30_000,
    },
    async () => {
      const stored: Record<string, string> = {}
      vi.resetModules()
      vi.stubGlobal('window', {
        __env: { FINERACT_PLATFORM_TENANT_IDENTIFIER: 'default' },
      })
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => stored[key] ?? null,
        setItem: () => {},
        removeItem: () => {},
      })
      const { getConfiguration } = await import('../fineract-openapi')
      const { OfficesApi } = await import('@/fineract-api')

      // The generated clients call through the global axios instance.
      const sent: InternalAxiosRequestConfig[] = []
      axios.defaults.adapter = async config => {
        sent.push(config)
        return { data: [], status: 200, statusText: 'OK', headers: {}, config }
      }

      // Built as the pages build theirs: when the module loads, before sign-in.
      const officesApi = new OfficesApi(getConfiguration())

      stored.mifosTenant = 'tenant2'
      stored.mifosToken = 'dGVuYW50MnVzZXI6c2VjcmV0'
      await officesApi.retrieveOffices()

      expect(sent[0].headers.Authorization).toBe(
        'Basic dGVuYW50MnVzZXI6c2VjcmV0'
      )
      expect(sent[0].headers['Fineract-Platform-TenantId']).toBe('tenant2')
      expect(sent[0].withCredentials).toBe(true)
    }
  )

  it(
    'follows the server chosen at sign-in, without a reload',
    { timeout: 30_000 },
    async () => {
      const { officesApi, sent, stored } = await setup('https://localhost:8443')

      stored.mifosServer = 'https://a.example.org'
      await officesApi.retrieveOffices()
      stored.mifosServer = 'https://b.example.org/'
      await officesApi.retrieveOffices()

      expect(sent.map(config => config.url)).toEqual([
        'https://a.example.org/fineract-provider/api/v1/offices',
        'https://b.example.org/fineract-provider/api/v1/offices',
      ])
    }
  )

  it(
    'stays relative behind the reverse-proxy',
    { timeout: 30_000 },
    async () => {
      const { officesApi, sent, stored } = await setup('')

      stored.mifosServer = 'https://ignored.example.org'
      await officesApi.retrieveOffices()

      expect(sent[0].url).toBe('/fineract-provider/api/v1/offices')
    }
  )

  it(
    'checks the chosen server, not the configured one, for HTTPS',
    { timeout: 30_000 },
    async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { officesApi, sent, stored } = await setup(
        'http://configured.example.org'
      )
      stored.mifosOidcAccessToken = 'secret-jwt'

      stored.mifosServer = 'https://chosen.example.org'
      await officesApi.retrieveOffices()
      stored.mifosServer = 'http://chosen.example.org'
      await officesApi.retrieveOffices()

      expect(sent[0].headers.Authorization).toBe('Bearer secret-jwt')
      expect(sent[1].headers.Authorization).toBeUndefined()
    }
  )
})
