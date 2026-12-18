/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'
import { AxiosError, AxiosHeaders, CanceledError } from 'axios'
import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios'

const DAY = 24 * 60 * 60 * 1000
const dispatched: Event[] = []
const assignedUrls: string[] = []

function stubEnv(env: Record<string, string>, stored: Record<string, string>) {
  vi.resetModules()
  dispatched.length = 0
  assignedUrls.length = 0

  vi.stubGlobal('window', {
    __env: env,
    location: {
      origin: 'https://app.example.org',
      pathname: '/organization/investors',
      assign: (url: string) => assignedUrls.push(url),
    },
    dispatchEvent: (event: Event) => {
      dispatched.push(event)
      return true
    },
    addEventListener: () => {},
    removeEventListener: () => {},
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
}

function refused(
  config: InternalAxiosRequestConfig,
  status: number,
  data: unknown
) {
  return new AxiosError('refused', 'ERR_BAD_REQUEST', config, null, {
    status,
    statusText: '',
    headers: {},
    config,
    data,
  } as AxiosResponse)
}

const outdatedError = {
  httpStatusCode: '400',
  userMessageGlobalisationCode: 'error.msg.password.outdated',
  errors: [
    {
      userMessageGlobalisationCode: 'error.msg.password.outdated',
      args: [{ value: 7 }],
    },
  ],
}

const bare403 = {
  status: 403,
  error: 'Forbidden',
  path: '/fineract-provider/api/v1/external-asset-owners/search',
}

afterEach(() => {
  vi.doUnmock('@/lib/oidc-session')
  vi.unstubAllGlobals()
})

describe('Investors real transport routing and session isolation', () => {
  it(
    'routes direct-server Basic + 2FA requests to the session server and tenant, ignoring unrelated pending storage',
    { timeout: 30_000 },
    async () => {
      const stored: Record<string, string> = {}
      stubEnv({ FINERACT_API_URL: 'https://configured.example.org' }, stored)

      const { default: fineract } = await import('@/lib/axios')
      const { commitPasswordSession } = await import('@/lib/http-client')
      const { getSessionConfiguration } = await import('@/lib/fineract-openapi')
      const { ExternalAssetOwnersApi } = await import('@/fineract-api')

      const session = commitPasswordSession({
        authKey: btoa('alice:synthetic-pass'),
        target: { server: 'https://selected.example.org/', tenant: 'tenantA' },
        user: { userId: 1, username: 'alice' },
        twoFactor: {
          token: 'tfa-abc',
          validTo: Date.now() + DAY,
          rememberMe: true,
        },
      })

      // Simulate unrelated/stale loose storage writes (must NOT redirect session).
      stored.mifosServer = 'https://evil.example.org'
      stored.mifosTenant = 'tenantB'

      const sent: InternalAxiosRequestConfig[] = []
      fineract.defaults.adapter = async config => {
        sent.push(config)
        return {
          data: { content: [], totalElements: 0 },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        }
      }

      const api = new ExternalAssetOwnersApi(
        getSessionConfiguration(session),
        undefined,
        fineract
      )
      await api.searchInvestorData({ page: 0, size: 50, request: {} })

      expect(sent).toHaveLength(1)
      expect(sent[0].baseURL).toBe(
        'https://selected.example.org/fineract-provider/api/'
      )
      expect(sent[0].url).toBe('/v1/external-asset-owners/search')
      expect(sent[0].headers['Fineract-Platform-TenantId']).toBe('tenantA')
      expect(sent[0].headers.Authorization).toBe(
        `Basic ${btoa('alice:synthetic-pass')}`
      )
      expect(sent[0].headers['Fineract-Platform-TFA-Token']).toBe('tfa-abc')
    }
  )

  it(
    'routes proxy-mode OIDC requests relatively with bearer token and session tenant',
    { timeout: 30_000 },
    async () => {
      const stored: Record<string, string> = {}
      stubEnv({ FINERACT_API_URL: '' }, stored)

      const { default: fineract } = await import('@/lib/axios')
      const { commitOidcSession } = await import('@/lib/http-client')
      const { getSessionConfiguration } = await import('@/lib/fineract-openapi')
      const { ExternalAssetOwnersApi } = await import('@/fineract-api')

      const session = commitOidcSession({
        accessToken: 'synthetic-oidc-token',
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        target: { server: 'https://app.example.org', tenant: 'proxyTenant' },
      })

      const sent: InternalAxiosRequestConfig[] = []
      fineract.defaults.adapter = async config => {
        sent.push(config)
        return {
          data: { content: [], totalElements: 0 },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        }
      }

      const api = new ExternalAssetOwnersApi(
        getSessionConfiguration(session),
        undefined,
        fineract
      )
      await api.searchInvestorData({ page: 1, size: 100, request: {} })

      expect(sent).toHaveLength(1)
      expect(sent[0].baseURL).toBe('/fineract-provider/api')
      expect(sent[0].url).toBe('/v1/external-asset-owners/search')
      expect(sent[0].headers['Fineract-Platform-TenantId']).toBe('proxyTenant')
      expect(sent[0].headers.Authorization).toBe('Bearer synthetic-oidc-token')
    }
  )

  it(
    'blocks sending a session-bound request after the session changes',
    { timeout: 30_000 },
    async () => {
      const stored: Record<string, string> = {}
      stubEnv({ FINERACT_API_URL: 'https://selected.example.org' }, stored)

      const { default: fineract } = await import('@/lib/axios')
      const { commitPasswordSession } = await import('@/lib/http-client')
      const { getSessionConfiguration } = await import('@/lib/fineract-openapi')
      const { ExternalAssetOwnersApi } = await import('@/fineract-api')

      const s1 = commitPasswordSession({
        authKey: btoa('alice:synthetic-pass'),
        target: { server: 'https://selected.example.org', tenant: 'tenantA' },
        user: { userId: 1, username: 'alice' },
      })

      const api = new ExternalAssetOwnersApi(
        getSessionConfiguration(s1),
        undefined,
        fineract
      )

      // Replace session before dispatch
      commitPasswordSession({
        authKey: btoa('bob:synthetic-pass'),
        target: { server: 'https://other.example.org', tenant: 'tenantB' },
        user: { userId: 2, username: 'bob' },
      })

      const adapter = vi.fn()
      fineract.defaults.adapter = adapter

      await expect(
        api.searchInvestorData({ page: 0, size: 50, request: {} })
      ).rejects.toBeInstanceOf(CanceledError)
      expect(adapter).not.toHaveBeenCalled()
    }
  )

  it(
    'suppresses password-expiry and two-factor side effects for retired sessions while preserving them for the active session',
    { timeout: 30_000 },
    async () => {
      const stored: Record<string, string> = {}
      stubEnv({ FINERACT_API_URL: 'https://a.example.org' }, stored)

      const { default: fineract } = await import('@/lib/axios')
      const { commitPasswordSession } = await import('@/lib/http-client')

      commitPasswordSession({
        authKey: btoa('alice:synthetic-pass'),
        target: { server: 'https://a.example.org', tenant: 'tenantA' },
        user: { userId: 1, username: 'alice' },
      })

      let rejectOldPassword!: (err: unknown) => void
      let rejectOldTfa!: (err: unknown) => void
      let calls = 0

      fineract.defaults.adapter = config => {
        calls += 1
        if (calls === 1) {
          return new Promise((_, reject) => {
            rejectOldPassword = () =>
              reject(refused(config, 400, outdatedError))
          })
        }
        return new Promise((_, reject) => {
          rejectOldTfa = () => reject(refused(config, 403, bare403))
        })
      }

      const oldPwdPromise = fineract.post(
        '/v1/external-asset-owners/search',
        {}
      )
      const oldTfaPromise = fineract.post(
        '/v1/external-asset-owners/search',
        {}
      )

      await vi.waitFor(() => expect(calls).toBe(2))

      // Switch to a new session while both requests are in flight.
      commitPasswordSession({
        authKey: btoa('bob:synthetic-pass'),
        target: { server: 'https://b.example.org', tenant: 'tenantB' },
        user: { userId: 2, username: 'bob' },
      })

      rejectOldPassword(null)
      rejectOldTfa(null)

      await expect(oldPwdPromise).rejects.toBeInstanceOf(AxiosError)
      await expect(oldTfaPromise).rejects.toBeInstanceOf(AxiosError)
      expect(dispatched).toHaveLength(0)

      // Active-session error still triggers the expected event.
      fineract.defaults.adapter = async config => {
        throw refused(config, 400, outdatedError)
      }
      await expect(
        fineract.post('/v1/external-asset-owners/search', {})
      ).rejects.toBeInstanceOf(AxiosError)
      expect(dispatched.map(e => e.type)).toEqual(['mifos:password-expired'])
    }
  )

  it(
    'refuses to send a bearer token over cleartext when the final destination is http',
    { timeout: 30_000 },
    async () => {
      const stored: Record<string, string> = {}
      stubEnv({ FINERACT_API_URL: 'https://secure.example.org' }, stored)

      const { default: fineract } = await import('@/lib/axios')
      const { commitOidcSession } = await import('@/lib/http-client')

      commitOidcSession({
        accessToken: 'synthetic-oidc-token',
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        target: { server: 'https://secure.example.org', tenant: 'default' },
      })

      const adapter = vi.fn()
      fineract.defaults.adapter = adapter

      await expect(
        fineract.post(
          'http://insecure.example.org/fineract-provider/api/v1/external-asset-owners/search',
          {}
        )
      ).rejects.toThrow(/non-https Fineract URL/)
      expect(adapter).not.toHaveBeenCalled()
    }
  )

  it(
    'suppresses OIDC renewal teardown and retry when the session changes while renewal is in flight',
    { timeout: 30_000 },
    async () => {
      const stored: Record<string, string> = {}
      stubEnv({ FINERACT_API_URL: 'https://a.example.org' }, stored)

      const endOidcSession = vi.fn(async () => true)
      let resolveRenewal!: (value: {
        status: 'invalid' | 'renewed'
        token?: string
      }) => void
      const renewOidcSession = vi.fn(
        () =>
          new Promise(resolve => {
            resolveRenewal = resolve
          })
      )

      vi.doMock('@/lib/oidc-session', () => ({
        isOidcSessionEstablished: () => true,
        renewOidcSession,
        endOidcSession,
      }))

      const { default: fineract } = await import('@/lib/axios')
      const { commitOidcSession, commitPasswordSession } =
        await import('@/lib/http-client')

      commitOidcSession({
        accessToken: 'oidc-old',
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        target: { server: 'https://a.example.org', tenant: 'tenantA' },
      })

      const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
        throw refused(config, 401, {})
      })
      fineract.defaults.adapter = adapter

      const request = fineract.post('/v1/external-asset-owners/search', {})

      // Wait for renewal to begin
      await vi.waitFor(() => expect(renewOidcSession).toHaveBeenCalledTimes(1))

      // Session changes while renewal is awaited
      commitPasswordSession({
        authKey: btoa('bob:synthetic-pass'),
        target: { server: 'https://b.example.org', tenant: 'tenantB' },
        user: { userId: 2, username: 'bob' },
      })

      resolveRenewal({ status: 'invalid' })

      await expect(request).rejects.toBeInstanceOf(AxiosError)
      expect(endOidcSession).not.toHaveBeenCalled()
      expect(assignedUrls).toHaveLength(0)
      expect(adapter).toHaveBeenCalledTimes(1)
    }
  )

  it(
    'renews an owned OIDC 401 after passive expiry and retries on the original target',
    { timeout: 30_000 },
    async () => {
      const stored: Record<string, string> = {}
      stubEnv({ FINERACT_API_URL: 'https://configured.example.org' }, stored)

      const endOidcSession = vi.fn(async () => true)
      const renewOidcSession = vi.fn<
        (
          token: string,
          sessionId: string
        ) => Promise<{
          status: 'renewed'
          token: string
        }>
      >()

      vi.doMock('@/lib/oidc-session', () => ({
        isOidcSessionEstablished: () => true,
        renewOidcSession,
        endOidcSession,
      }))

      const { default: fineract } = await import('@/lib/axios')
      const { commitOidcSession, setOidcToken } =
        await import('@/lib/http-client')

      const session = commitOidcSession({
        accessToken: 'oidc-old',
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        target: { server: 'https://selected.example.org', tenant: 'tenantA' },
      })

      renewOidcSession.mockImplementation(async (_token, sessionId) => {
        expect(
          setOidcToken(
            'oidc-renewed',
            Math.floor(Date.now() / 1000) + 3600,
            sessionId
          )
        ).toBe(true)
        return { status: 'renewed', token: 'oidc-renewed' }
      })

      const seen: { baseURL?: string; tenant?: unknown; auth?: unknown }[] = []
      fineract.defaults.adapter = async config => {
        seen.push({
          baseURL: config.baseURL,
          tenant: new AxiosHeaders(config.headers).get(
            'Fineract-Platform-TenantId'
          ),
          auth: new AxiosHeaders(config.headers).get('Authorization'),
        })
        if (seen.length === 1) {
          setOidcToken(
            'oidc-old',
            Math.floor(Date.now() / 1000) - 10,
            session.id
          )
          throw refused(config, 401, {})
        }
        return {
          data: { content: [], totalElements: 0 },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        }
      }

      const res = await fineract.post('/v1/external-asset-owners/search', {})
      expect(res.status).toBe(200)
      expect(seen).toEqual([
        {
          baseURL: 'https://selected.example.org/fineract-provider/api/',
          tenant: 'tenantA',
          auth: 'Bearer oidc-old',
        },
        {
          baseURL: 'https://selected.example.org/fineract-provider/api/',
          tenant: 'tenantA',
          auth: 'Bearer oidc-renewed',
        },
      ])
    }
  )

  it(
    'redirects to login after ending the active session on an invalid OIDC renewal, but not when superseded',
    { timeout: 30_000 },
    async () => {
      const stored: Record<string, string> = {}
      stubEnv({ FINERACT_API_URL: 'https://a.example.org' }, stored)

      const renewOidcSession = vi.fn(async () => ({
        status: 'invalid' as const,
      }))
      const endOidcSession = vi.fn(async () => {
        delete stored.mifosAuthSessionV2
        delete stored.mifosOidcAccessToken
        return true
      })

      vi.doMock('@/lib/oidc-session', () => ({
        isOidcSessionEstablished: () => true,
        renewOidcSession,
        endOidcSession,
      }))

      const { default: fineract } = await import('@/lib/axios')
      const { commitOidcSession, commitPasswordSession } =
        await import('@/lib/http-client')

      const s1 = commitOidcSession({
        accessToken: 'oidc-old',
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        target: { server: 'https://a.example.org', tenant: 'tenantA' },
      })

      fineract.defaults.adapter = async config => {
        throw refused(config, 401, {})
      }

      await expect(
        fineract.post('/v1/external-asset-owners/search', {})
      ).rejects.toBeInstanceOf(AxiosError)
      expect(endOidcSession).toHaveBeenCalledWith(s1.id)
      expect(assignedUrls).toEqual(['/login'])

      // If a newer session started before endOidcSession resolved, skip redirect.
      assignedUrls.length = 0
      const s2 = commitOidcSession({
        accessToken: 'oidc-s2',
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        target: { server: 'https://a.example.org', tenant: 'tenantA' },
      })
      endOidcSession.mockImplementationOnce(async () => {
        commitPasswordSession({
          authKey: btoa('bob:synthetic-pass'),
          target: { server: 'https://b.example.org', tenant: 'tenantB' },
          user: { userId: 2, username: 'bob' },
        })
        return false
      })

      await expect(
        fineract.post('/v1/external-asset-owners/search', {})
      ).rejects.toBeInstanceOf(AxiosError)
      expect(endOidcSession).toHaveBeenCalledWith(s2.id)
      expect(assignedUrls).toEqual([])
    }
  )
})
