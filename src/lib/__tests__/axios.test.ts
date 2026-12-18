/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios'

const basicSessionStorage = (
  credential: string,
  options?: {
    id?: string
    tenant?: string
    server?: string
    tfaToken?: string
    tfaValidTo?: number
  }
): Record<string, string> => {
  const id = options?.id ?? 'basic-session-1'
  const tenant = options?.tenant ?? 'default'
  const server = options?.server ?? 'https://fineract.example.org'
  const out: Record<string, string> = {
    mifosTenant: tenant,
    mifosAuthSessionV2: JSON.stringify({
      id,
      mode: 'basic',
      credential,
      server,
      tenant,
    }),
    [`mifosSessionCredential:${id}`]: JSON.stringify({ credential }),
  }
  if (options?.tfaToken) {
    out[`mifosTwoFactorToken:${id}`] = JSON.stringify({
      token: options.tfaToken,
      validTo: options.tfaValidTo ?? Date.now() + 60_000,
    })
  }
  return out
}

const oidcSessionStorage = (
  token: string,
  options?: {
    id?: string
    expiresAt?: number
    tenant?: string
    server?: string
    principal?: string
  }
): Record<string, string> => {
  const id = options?.id ?? 'oidc-session-1'
  const tenant = options?.tenant ?? 'default'
  const server = options?.server ?? 'https://fineract.example.org'
  const expiresAt = options?.expiresAt ?? Math.floor(Date.now() / 1000) + 300
  const principal =
    options?.principal ??
    JSON.stringify(['https://idp.example.org', 'alice-sub'])
  return {
    mifosTenant: tenant,
    mifosAuthSessionV2: JSON.stringify({
      id,
      mode: 'oidc',
      credential: token,
      expiresAt,
      server,
      tenant,
      principal,
    }),
    [`mifosSessionCredential:${id}`]: JSON.stringify({
      credential: token,
      expiresAt,
    }),
  }
}

async function setup(options?: {
  env?: Record<string, string>
  stored?: Record<string, string>
  pathname?: string
  origin?: string
  oidcEstablished?: boolean
}) {
  vi.resetModules()

  const stored = { ...(options?.stored ?? {}) }
  const assign = vi.fn()
  const dispatched: Event[] = []

  vi.stubGlobal('window', {
    __env: options?.env ?? { FINERACT_API_URL: 'https://fineract.example.org' },
    location: {
      origin: options?.origin ?? 'https://app.example.org',
      pathname: options?.pathname ?? '/clients',
      assign,
    },
    dispatchEvent: (event: Event) => {
      dispatched.push(event)
      return true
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
  const endOidcSession = vi.fn(async (sessionId?: string) => {
    const raw = stored.mifosAuthSessionV2
    if (!raw) return false
    const parsed = JSON.parse(raw) as { id?: string }
    if (sessionId && parsed.id !== sessionId) return false
    delete stored.mifosAuthSessionV2
    if (parsed.id) {
      delete stored[`mifosSessionCredential:${parsed.id}`]
    }
    return true
  })
  const isOidcSessionEstablished = vi.fn(
    () => options?.oidcEstablished ?? false
  )

  vi.doMock('@/lib/oidc-session', () => ({
    renewOidcSession,
    endOidcSession,
    isOidcSessionEstablished,
  }))

  const { default: fineract, getServerUrl } = await import('../axios')

  const sent: InternalAxiosRequestConfig[] = []
  const sentAuthHeaders: Array<string | undefined> = []
  let handler: (
    config: InternalAxiosRequestConfig
  ) => Promise<AxiosResponse> = async config => ({
    data: { ok: true },
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  })

  fineract.defaults.adapter = async config => {
    sent.push(config)
    sentAuthHeaders.push(config.headers?.Authorization as string | undefined)
    return handler(config)
  }

  const setAdapter = (
    fn: (config: InternalAxiosRequestConfig) => Promise<AxiosResponse>
  ) => {
    handler = fn
  }

  return {
    fineract,
    getServerUrl,
    stored,
    sent,
    sentAuthHeaders,
    setAdapter,
    assign,
    dispatched,
    renewOidcSession,
    endOidcSession,
    isOidcSessionEstablished,
  }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.doUnmock('@/lib/oidc-session')
})

describe('baseURL and getServerUrl handling', () => {
  it('overrides baseURL from localStorage.mifosServer when envConfig.apiUrl is configured', async () => {
    const { fineract, getServerUrl, sent } = await setup({
      env: { FINERACT_API_URL: 'https://default.example.org' },
      stored: { mifosServer: 'https://custom.example.org:8443/' },
    })

    expect(getServerUrl()).toBe('https://custom.example.org:8443')

    await fineract.get('/v1/offices')
    expect(sent[0].baseURL).toBe(
      'https://custom.example.org:8443/fineract-provider/api/'
    )
  })

  it('keeps relative baseURL in Docker reverse-proxy mode even if mifosServer is in localStorage', async () => {
    const { fineract, sent } = await setup({
      env: { FINERACT_API_URL: '' },
      stored: { mifosServer: 'https://should-be-ignored.example.org' },
    })

    await fineract.get('/v1/offices')
    expect(sent[0].baseURL).toBe('/fineract-provider/api')
  })
})

describe('request interceptor headers and bearer HTTPS guard', () => {
  it('preserves caller-supplied Authorization and strips stored two-factor token', async () => {
    const { fineract, sent } = await setup({
      stored: basicSessionStorage(btoa('old:pass'), {
        tenant: 'default',
        tfaToken: 'old-tfa',
      }),
    })

    await fineract.get('/v1/userdetails', {
      headers: { Authorization: 'Bearer candidate-token' },
    })

    expect(sent[0].headers.Authorization).toBe('Bearer candidate-token')
    expect(sent[0].headers['Fineract-Platform-TFA-Token']).toBeUndefined()
    // Explicit Authorization calls must not inherit the active session's tenant.
    expect(sent[0].headers['Fineract-Platform-TenantId']).toBeUndefined()
  })

  it('preserves caller-supplied Fineract-Platform-TenantId over stored tenant', async () => {
    const { fineract, sent } = await setup({
      stored: basicSessionStorage(btoa('user:pass'), {
        tenant: 'other-tenant',
      }),
    })

    await fineract.get('/v1/offices', {
      headers: { 'Fineract-Platform-TenantId': 'bound-tenant' },
    })

    expect(sent[0].headers['Fineract-Platform-TenantId']).toBe('bound-tenant')
  })

  it('refuses to send a Bearer token when the committed session server is non-HTTPS', async () => {
    const { fineract, sent } = await setup({
      env: { FINERACT_API_URL: 'https://safe.example.org' },
      stored: {
        mifosServer: 'https://safe.example.org',
        ...oidcSessionStorage('secret-jwt', {
          server: 'http://insecure-override.example.org',
        }),
      },
    })

    await expect(fineract.get('/v1/clients')).rejects.toThrow(
      'Refusing to send an OIDC bearer token to a non-https Fineract URL: http://insecure-override.example.org/fineract-provider/api/'
    )
    expect(sent).toHaveLength(0)
  })

  it('refuses to send a caller-supplied Bearer token to an absolute non-HTTPS request URL', async () => {
    const { fineract, sent } = await setup({
      env: { FINERACT_API_URL: 'https://safe.example.org' },
    })

    await expect(
      fineract.get('http://attacker.example.org/v1/clients', {
        headers: { Authorization: 'Bearer secret-jwt' },
      })
    ).rejects.toThrow(
      'Refusing to send an OIDC bearer token to a non-https Fineract URL: http://attacker.example.org/v1/clients'
    )
    expect(sent).toHaveLength(0)
  })

  it('allows sending a Bearer token over relative proxy URLs', async () => {
    const { fineract, sent } = await setup({
      env: { FINERACT_API_URL: '' },
      stored: oidcSessionStorage('secret-jwt', {
        server: 'https://app.example.org',
      }),
    })

    await fineract.get('/v1/clients')
    expect(sent).toHaveLength(1)
    expect(sent[0].headers.Authorization).toBe('Bearer secret-jwt')
  })
})

describe('response interceptor 401 OIDC renewal', () => {
  const OIDC_SESSION_ID = 'oidc-session-1'
  const validOidcStorage = () =>
    oidcSessionStorage('stale-jwt', { id: OIDC_SESSION_ID })

  const makeStatusError = async (
    config: InternalAxiosRequestConfig,
    status: number,
    statusText: string
  ) => {
    const { AxiosError } = await import('axios')
    return new AxiosError(statusText, 'ERR_BAD_REQUEST', config, null, {
      status,
      statusText,
      headers: {},
      config,
      data: {},
    })
  }

  const make401 = (config: InternalAxiosRequestConfig) =>
    makeStatusError(config, 401, 'Unauthorized')

  it('does not attempt renewal on non-401 responses even with an established OIDC session', async () => {
    const { fineract, setAdapter, renewOidcSession } = await setup({
      stored: validOidcStorage(),
      oidcEstablished: true,
    })

    for (const status of [403, 500]) {
      setAdapter(async config => {
        throw await makeStatusError(config, status, 'Error')
      })

      await expect(fineract.get('/v1/clients')).rejects.toMatchObject({
        response: { status },
      })
    }

    expect(renewOidcSession).not.toHaveBeenCalled()
  })

  it('does not attempt renewal on Basic auth 401', async () => {
    const { fineract, setAdapter, renewOidcSession } = await setup({
      stored: basicSessionStorage(btoa('user:pass')),
      oidcEstablished: true,
    })

    setAdapter(async config => {
      throw await make401(config)
    })

    await expect(fineract.get('/v1/clients')).rejects.toMatchObject({
      response: { status: 401 },
    })
    expect(renewOidcSession).not.toHaveBeenCalled()
  })

  it('does not renew when OIDC session is not established yet', async () => {
    const { fineract, setAdapter, renewOidcSession } = await setup({
      stored: validOidcStorage(),
      oidcEstablished: false,
    })

    setAdapter(async config => {
      throw await make401(config)
    })

    await expect(fineract.get('/v1/userdetails')).rejects.toMatchObject({
      response: { status: 401 },
    })
    expect(renewOidcSession).not.toHaveBeenCalled()
  })

  it('skips renewal for public endpoints (/auth/test and /health)', async () => {
    const { fineract, setAdapter, renewOidcSession } = await setup({
      stored: validOidcStorage(),
      oidcEstablished: true,
    })

    setAdapter(async config => {
      throw await make401(config)
    })

    await expect(fineract.get('/v1/auth/test')).rejects.toMatchObject({
      response: { status: 401 },
    })
    await expect(fineract.get('/health')).rejects.toMatchObject({
      response: { status: 401 },
    })
    expect(renewOidcSession).not.toHaveBeenCalled()
  })

  it('still renews when /health appears only in the query string', async () => {
    const { fineract, stored, setAdapter, renewOidcSession } = await setup({
      stored: validOidcStorage(),
      oidcEstablished: true,
    })

    renewOidcSession.mockImplementationOnce(async () => {
      stored[`mifosSessionCredential:${OIDC_SESSION_ID}`] = JSON.stringify({
        credential: 'fresh-jwt',
        expiresAt: Math.floor(Date.now() / 1000) + 600,
      })
      return {
        status: 'renewed',
        token: 'fresh-jwt',
      }
    })

    let calls = 0
    setAdapter(async config => {
      calls += 1
      if (calls === 1) throw await make401(config)
      return {
        data: { recovered: true },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      }
    })

    const res = await fineract.get('/v1/clients?next=/health')
    expect(res.data).toEqual({ recovered: true })
    expect(renewOidcSession).toHaveBeenCalledWith('stale-jwt', OIDC_SESSION_ID)
  })

  it('retries once with the renewed bearer token and does not loop if the retry also 401s', async () => {
    const {
      fineract,
      stored,
      sent,
      sentAuthHeaders,
      setAdapter,
      renewOidcSession,
    } = await setup({
      stored: validOidcStorage(),
      oidcEstablished: true,
    })

    renewOidcSession.mockImplementation(async () => {
      stored[`mifosSessionCredential:${OIDC_SESSION_ID}`] = JSON.stringify({
        credential: 'fresh-jwt',
        expiresAt: Math.floor(Date.now() / 1000) + 600,
      })
      return {
        status: 'renewed',
        token: 'fresh-jwt',
      }
    })

    setAdapter(async config => {
      throw await make401(config)
    })

    await expect(fineract.get('/v1/clients')).rejects.toMatchObject({
      response: { status: 401 },
    })

    expect(renewOidcSession).toHaveBeenCalledTimes(1)
    expect(sent).toHaveLength(2)
    expect(sentAuthHeaders).toEqual(['Bearer stale-jwt', 'Bearer fresh-jwt'])
  })

  it('ends OIDC session and redirects to /login when renewal returns invalid', async () => {
    const { fineract, setAdapter, renewOidcSession, endOidcSession, assign } =
      await setup({
        stored: validOidcStorage(),
        oidcEstablished: true,
        pathname: '/loans',
      })

    renewOidcSession.mockResolvedValueOnce({ status: 'invalid' })
    setAdapter(async config => {
      throw await make401(config)
    })

    await expect(fineract.get('/v1/loans')).rejects.toMatchObject({
      response: { status: 401 },
    })

    expect(endOidcSession).toHaveBeenCalledWith(OIDC_SESSION_ID)
    expect(assign).toHaveBeenCalledWith('/login')
  })

  it('ends OIDC session without redirecting when already on /login or /callback', async () => {
    for (const pathname of ['/login', '/callback']) {
      const { fineract, setAdapter, renewOidcSession, endOidcSession, assign } =
        await setup({
          stored: validOidcStorage(),
          oidcEstablished: true,
          pathname,
        })

      renewOidcSession.mockResolvedValueOnce({ status: 'invalid' })
      setAdapter(async config => {
        throw await make401(config)
      })

      await expect(fineract.get('/v1/loans')).rejects.toMatchObject({
        response: { status: 401 },
      })

      expect(endOidcSession).toHaveBeenCalledWith(OIDC_SESSION_ID)
      expect(assign).not.toHaveBeenCalled()
    }
  })

  it('leaves the session intact when renewal returns unavailable', async () => {
    const { fineract, setAdapter, renewOidcSession, endOidcSession, assign } =
      await setup({
        stored: validOidcStorage(),
        oidcEstablished: true,
        pathname: '/loans',
      })

    renewOidcSession.mockResolvedValueOnce({ status: 'unavailable' })
    setAdapter(async config => {
      throw await make401(config)
    })

    await expect(fineract.get('/v1/loans')).rejects.toMatchObject({
      response: { status: 401 },
    })

    expect(endOidcSession).not.toHaveBeenCalled()
    expect(assign).not.toHaveBeenCalled()
  })
})
