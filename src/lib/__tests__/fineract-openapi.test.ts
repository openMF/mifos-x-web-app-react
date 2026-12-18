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
  vi.doUnmock('@/lib/oidc-session')
  vi.unstubAllGlobals()
})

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
      stored.mifosAuthSessionV2 = JSON.stringify({
        id: 'session-openapi-1',
        mode: 'basic',
        credential: 'dGVuYW50MnVzZXI6c2VjcmV0',
        server: 'https://localhost:8443',
        tenant: 'tenant2',
      })
      await officesApi.retrieveOffices()

      expect(sent[0].headers.Authorization).toBe(
        'Basic dGVuYW50MnVzZXI6c2VjcmV0'
      )
      expect(sent[0].headers['Fineract-Platform-TenantId']).toBe('tenant2')
      expect(sent[0].withCredentials).toBe(true)
      expect(
        sent[0] as InternalAxiosRequestConfig & {
          _sessionId?: string
          _usesActiveSession?: boolean
        }
      ).toMatchObject({
        _sessionId: 'session-openapi-1',
        _usesActiveSession: true,
      })
    }
  )

  it(
    'routes a generated OfficesApi request to the selected session server instead of the deployment server',
    { timeout: 30_000 },
    async () => {
      const stored: Record<string, string> = {}
      vi.resetModules()
      vi.stubGlobal('window', {
        __env: {
          FINERACT_API_URL: 'https://deployment.example.org',
          FINERACT_API_PROVIDER: '/fineract-provider',
          FINERACT_API_VERSION: '/api',
          FINERACT_PLATFORM_TENANT_IDENTIFIER: 'default',
        },
        location: { origin: 'https://app.example.org', pathname: '/offices' },
      })
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => stored[key] ?? null,
        setItem: (key: string, value: string) => {
          stored[key] = value
        },
        removeItem: (key: string) => {
          delete stored[key]
        },
      })
      await import('../axios')
      const { commitPasswordSession } = await import('../http-client')
      const { getConfiguration } = await import('../fineract-openapi')
      const { OfficesApi } = await import('@/fineract-api')

      const sent: InternalAxiosRequestConfig[] = []
      axios.defaults.adapter = async config => {
        sent.push(config)
        return { data: [], status: 200, statusText: 'OK', headers: {}, config }
      }

      const officesApi = new OfficesApi(getConfiguration())
      commitPasswordSession({
        authKey: 'c2VsZWN0ZWQ6c2VjcmV0',
        target: { server: 'https://selected.example.org', tenant: 'selected' },
      })

      await officesApi.retrieveOffices()

      expect(sent[0].url).toMatch(
        /^https:\/\/selected\.example\.org\/fineract-provider\/api\/v1\/offices/
      )
      expect(sent[0].url).not.toContain('deployment.example.org')
      expect(sent[0].headers.Authorization).toBe('Basic c2VsZWN0ZWQ6c2VjcmV0')
      expect(sent[0].headers['Fineract-Platform-TenantId']).toBe('selected')
    }
  )

  it(
    'renews an expired OIDC session before dispatching through a generated global-axios client and honors AbortSignal',
    { timeout: 30_000 },
    async () => {
      const stored: Record<string, string> = {}
      vi.resetModules()
      vi.stubGlobal('window', {
        __env: {
          FINERACT_API_URL: '',
          FINERACT_API_PROVIDER: '/fineract-provider',
          FINERACT_API_VERSION: '/api',
        },
        location: {
          origin: 'https://app.example.org',
          pathname: '/manage-funds',
          assign: vi.fn(),
        },
      })
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => stored[key] ?? null,
        setItem: (key: string, value: string) => {
          stored[key] = value
        },
        removeItem: (key: string) => {
          delete stored[key]
        },
      })

      const renewOidcSession = vi.fn()
      vi.doMock('@/lib/oidc-session', () => ({
        endOidcSession: vi.fn(async () => true),
        isOidcSessionEstablished: () => true,
        renewOidcSession,
      }))

      await import('../axios')
      const http = await import('../http-client')
      const { getConfiguration } = await import('../fineract-openapi')
      const { FundsApi } = await import('@/fineract-api')

      const sent: InternalAxiosRequestConfig[] = []
      axios.defaults.adapter = async config => {
        sent.push(config)
        return { data: [], status: 200, statusText: 'OK', headers: {}, config }
      }

      const fundsApi = new FundsApi(getConfiguration())
      const session = http.commitOidcSession({
        accessToken: 'expired-token',
        expiresAt: Math.floor(Date.now() / 1000) - 60,
        target: { server: 'https://app.example.org', tenant: 'default' },
        principal: JSON.stringify(['https://idp.example.org', 'alice-sub']),
      })

      renewOidcSession.mockImplementationOnce(async () => {
        http.setOidcToken(
          'fresh-token',
          Math.floor(Date.now() / 1000) + 600,
          session.id
        )
        return { status: 'renewed', token: 'fresh-token' }
      })

      await fundsApi.retrieveFunds()
      expect(renewOidcSession).toHaveBeenCalledWith('expired-token', session.id)
      expect(sent[0].headers.Authorization).toBe('Bearer fresh-token')

      // Expire again and verify AbortController settles immediately while renewal hangs.
      http.setOidcToken(
        'expired-again',
        Math.floor(Date.now() / 1000) - 60,
        session.id
      )
      renewOidcSession.mockImplementationOnce(() => new Promise(() => {}))
      const controller = new AbortController()
      const request = fundsApi.retrieveFunds({ signal: controller.signal })
      controller.abort()
      await expect(request).rejects.toThrow(/aborted/i)
    }
  )

  it(
    'renews expired OIDC sessions for direct fineract callers while keeping auth and public endpoints unowned',
    { timeout: 30_000 },
    async () => {
      const stored: Record<string, string> = {}
      vi.resetModules()
      vi.stubGlobal('window', {
        __env: {
          FINERACT_API_URL: 'https://fineract.example.org',
          FINERACT_API_PROVIDER: '/fineract-provider',
          FINERACT_API_VERSION: '/api',
          FINERACT_PLUGIN_OIDC_ENABLED: 'true',
          FINERACT_PLUGIN_OIDC_API_URL: 'https://plugin.example.org/plugin/',
        },
        location: {
          origin: 'https://app.example.org',
          pathname: '/organization/sms-campaigns',
          assign: vi.fn(),
        },
      })
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => stored[key] ?? null,
        setItem: (key: string, value: string) => {
          stored[key] = value
        },
        removeItem: (key: string) => {
          delete stored[key]
        },
      })

      const renewOidcSession = vi.fn()
      vi.doMock('@/lib/oidc-session', () => ({
        endOidcSession: vi.fn(async () => true),
        isOidcSessionEstablished: () => true,
        renewOidcSession,
      }))

      const { default: fineract } = await import('../axios')
      const http = await import('../http-client')

      const sent: InternalAxiosRequestConfig[] = []
      fineract.defaults.adapter = async config => {
        sent.push(config)
        return { data: [], status: 200, statusText: 'OK', headers: {}, config }
      }

      const session = http.commitOidcSession({
        accessToken: 'expired-direct-token',
        expiresAt: Math.floor(Date.now() / 1000) - 60,
        target: { server: 'https://fineract.example.org', tenant: 'default' },
        principal: JSON.stringify(['https://idp.example.org', 'alice-sub']),
      })

      renewOidcSession.mockImplementationOnce(async () => {
        http.setOidcToken(
          'fresh-direct-token',
          Math.floor(Date.now() / 1000) + 600,
          session.id
        )
        return { status: 'renewed', token: 'fresh-direct-token' }
      })

      await fineract.get('v1/smscampaigns')
      expect(renewOidcSession).toHaveBeenCalledWith(
        'expired-direct-token',
        session.id
      )
      expect(sent[0].headers.Authorization).toBe('Bearer fresh-direct-token')

      // Expire again and verify plugin origin is allowed while login/health skip recovery.
      http.setOidcToken(
        'expired-plugin-token',
        Math.floor(Date.now() / 1000) - 60,
        session.id
      )
      await fineract.post('/v1/authentication', {
        username: 'u',
        password: 'p',
      })
      await fineract.get('/health')
      expect(renewOidcSession).toHaveBeenCalledTimes(1)
      expect(sent[1].headers.Authorization).toBeUndefined()
      expect(sent[2].headers.Authorization).toBeUndefined()

      renewOidcSession.mockImplementationOnce(async () => {
        http.setOidcToken(
          'fresh-plugin-token',
          Math.floor(Date.now() / 1000) + 600,
          session.id
        )
        return { status: 'renewed', token: 'fresh-plugin-token' }
      })
      await fineract.get(
        'https://plugin.example.org/plugin/authentication/user'
      )
      expect(renewOidcSession).toHaveBeenCalledTimes(2)
      expect(sent[3].headers.Authorization).toBe('Bearer fresh-plugin-token')

      // Dot-segment escapes outside the plugin authentication path are rejected.
      await expect(
        fineract.get(
          'https://plugin.example.org/plugin/authentication/../../other'
        )
      ).rejects.toThrow(/different origin/i)
      expect(sent).toHaveLength(4)

      // Transient renewal unavailability rejects with a clear non-cancel Error.
      http.setOidcToken(
        'expired-unavailable',
        Math.floor(Date.now() / 1000) - 60,
        session.id
      )
      renewOidcSession.mockResolvedValueOnce({ status: 'unavailable' })
      let caught: unknown
      try {
        await fineract.get('v1/smscampaigns')
      } catch (err) {
        caught = err
      }
      expect(axios.isCancel(caught)).toBe(false)
      expect(caught).toBeInstanceOf(Error)
      expect((caught as Error).message).toMatch(/temporarily unavailable/i)

      // Basic auth sessions must not send credentials to the cross-origin OIDC plugin URL.
      http.commitPasswordSession({
        authKey: 'dXNlcjpwYXNz',
        target: { server: 'https://fineract.example.org', tenant: 'default' },
      })
      await expect(
        fineract.get('https://plugin.example.org/plugin/authentication/user')
      ).rejects.toThrow(/different origin/i)
      expect(sent).toHaveLength(4)
    }
  )
})
