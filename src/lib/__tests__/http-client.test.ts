/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { InternalAxiosRequestConfig } from 'axios'

/**
 * Stub the runtime configuration (window.__env) and what the sign-in page
 * stored (localStorage), then load the modules fresh so they read it.
 */
function stub(env: Record<string, string>, stored: Record<string, string>) {
  vi.resetModules()
  vi.stubGlobal('window', {
    __env: env,
    location: { origin: 'https://app.example.org', pathname: '/home' },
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

/** The axios client, answering every request itself and recording it. */
async function loadAxios() {
  const { default: fineract } = await import('../axios')
  const sent: InternalAxiosRequestConfig[] = []
  fineract.defaults.adapter = async config => {
    sent.push(config)
    return { data: {}, status: 200, statusText: 'OK', headers: {}, config }
  }
  return { fineract, sent }
}

const signedInToTenant2 = {
  mifosTenant: 'tenant2',
  mifosToken: 'bWlmb3M6cGFzc3dvcmQ=',
  mifosAuthSessionV2: JSON.stringify({
    id: 'session-tenant2',
    mode: 'basic',
    credential: 'bWlmb3M6cGFzc3dvcmQ=',
    server: 'https://app.example.org',
    tenant: 'tenant2',
  }),
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('getTenantOptions', () => {
  it('offers the configured tenant first, then each listed one once', async () => {
    stub(
      {
        FINERACT_PLATFORM_TENANT_IDENTIFIER: 'tenant2',
        FINERACT_PLATFORM_TENANTS_IDENTIFIER: ' default, tenant2 ,,tenant3',
      },
      {}
    )
    const { getTenantOptions } = await import('../http-client')
    expect(getTenantOptions()).toEqual(['tenant2', 'default', 'tenant3'])
  })

  it('offers the default tenant when Docker left the variables empty', async () => {
    stub(
      {
        FINERACT_PLATFORM_TENANT_IDENTIFIER: '',
        FINERACT_PLATFORM_TENANTS_IDENTIFIER: '',
      },
      {}
    )
    const { getTenantOptions } = await import('../http-client')
    expect(getTenantOptions()).toEqual(['default'])
  })
})

describe('getTenantId', () => {
  it('is the tenant chosen at sign-in', async () => {
    stub({ FINERACT_PLATFORM_TENANT_IDENTIFIER: 'default' }, signedInToTenant2)
    const { getTenantId } = await import('../http-client')
    expect(getTenantId()).toBe('tenant2')
  })

  it('is the configured tenant until one is chosen', async () => {
    stub({ FINERACT_PLATFORM_TENANT_IDENTIFIER: 'tenant2' }, {})
    const { getTenantId } = await import('../http-client')
    expect(getTenantId()).toBe('tenant2')
  })
})

describe('signed in to a tenant other than the configured one', () => {
  const env = { FINERACT_PLATFORM_TENANT_IDENTIFIER: 'default' }

  it('signs in to the chosen tenant', async () => {
    stub(env, { mifosTenant: 'tenant2' })
    const { sent } = await loadAxios()
    const { loginFineract } = await import('@/pages/login/loginApi')

    await loginFineract('mifos', 'password')

    // Fineract reads the header first, so it decides the tenant.
    expect(sent[0].headers['Fineract-Platform-TenantId']).toBe('tenant2')
    expect(sent[0].params).toEqual({ tenantIdentifier: 'tenant2' })
  })

  it('sends that tenant from the generated clients', async () => {
    stub(env, signedInToTenant2)
    const { getAllHeaders } = await import('../http-client')
    expect(getAllHeaders()).toMatchObject({
      Authorization: 'Basic bWlmb3M6cGFzc3dvcmQ=',
      'Fineract-Platform-TenantId': 'tenant2',
    })
  })

  it('sends that tenant from the axios client', async () => {
    stub(env, signedInToTenant2)
    const { fineract, sent } = await loadAxios()

    await fineract.get('/offices')

    expect(sent[0].headers.Authorization).toBe('Basic bWlmb3M6cGFzc3dvcmQ=')
    expect(sent[0].headers['Fineract-Platform-TenantId']).toBe('tenant2')
  })

  it('does not attach credentials for a legacy session without a session record', async () => {
    stub(env, {
      mifosTenant: 'tenant2',
      mifosToken: 'bWlmb3M6cGFzc3dvcmQ=',
    })
    const { getAllHeaders, getAuthSession } = await import('../http-client')
    expect(getAuthSession()).toBeNull()
    expect(getAllHeaders().Authorization).toBeUndefined()
  })
})

describe('committed authentication context', () => {
  it('gets credential, target, and user details from the same published session', async () => {
    const stored: Record<string, string> = {}
    stub({ FINERACT_API_URL: 'https://deployment.example.org' }, stored)
    const http = await import('../http-client')
    const session = http.commitPasswordSession({
      authKey: 'test-credential',
      target: { server: 'https://selected.example.org', tenant: 'selected' },
      details: { permissions: ['READ_OFFICE'] },
    })

    // Legacy preference keys are independent of the committed session.
    stored.mifosToken = 'legacy-credential'
    stored.mifosTenant = 'legacy'
    stored.mifosServer = 'https://legacy.example.org'
    stored.mifosUserDetails = JSON.stringify({ permissions: ['ALL_FUNCTIONS'] })

    expect(http.getAuthenticatedContext()).toMatchObject({
      session,
      target: { server: 'https://selected.example.org', tenant: 'selected' },
      headers: {
        Authorization: 'Basic test-credential',
        'Fineract-Platform-TenantId': 'selected',
      },
    })
    expect(http.readSessionUserDetails()).toEqual({
      permissions: ['READ_OFFICE'],
    })
    expect(http.getAuthSession()).not.toHaveProperty('credential')
  })

  it('leaves the previous context usable when publication throws', async () => {
    const stored = { ...signedInToTenant2 }
    stub({}, stored)
    const http = await import('../http-client')
    const before = http.getAuthenticatedContext()
    vi.mocked(localStorage).setItem = () => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    }

    expect(() =>
      http.commitPasswordSession({
        authKey: 'replacement',
        target: { server: 'https://app.example.org', tenant: 'replacement' },
      })
    ).toThrow('Quota exceeded')
    expect(http.getAuthenticatedContext()).toEqual(before)
  })

  it('keeps the OIDC renewal owner after expiry without supplying an expired token', async () => {
    stub({}, {})
    const http = await import('../http-client')
    const session = http.commitOidcSession({
      accessToken: 'expired-token',
      expiresAt: Math.floor(Date.now() / 1000) - 10,
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: 'fixture-principal',
    })
    expect(http.getAuthenticatedContext()).toBeNull()
    expect(http.getStoredAuthSessionId()).toBe(session.id)
    expect(
      http.setOidcToken(
        'fresh-token',
        Math.floor(Date.now() / 1000) + 600,
        session.id
      )
    ).toBe(true)
    expect(http.getAuthenticatedContext()?.headers.Authorization).toBe(
      'Bearer fresh-token'
    )
  })

  it('keeps the previous OIDC credential and provider snapshot intact when atomic renewal write fails', async () => {
    const stored: Record<string, string> = {}
    stub({}, stored)
    const http = await import('../http-client')
    const session = http.commitOidcSession({
      accessToken: 'initial-token',
      expiresAt: Math.floor(Date.now() / 1000) + 600,
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: 'fixture-principal',
      providerUser: 'old-provider-user',
    })

    const origSetItem = localStorage.setItem
    let writeCount = 0
    vi.mocked(localStorage).setItem = (key: string, value: string) => {
      writeCount += 1
      if (key.startsWith('mifosSessionCredential:')) {
        throw new DOMException('Quota exceeded', 'QuotaExceededError')
      }
      origSetItem(key, value)
    }

    expect(() =>
      http.updateOidcSessionRenewal(
        session.id,
        'new-token',
        Math.floor(Date.now() / 1000) + 1200,
        'new-provider-user'
      )
    ).toThrow('Quota exceeded')

    // Published in a single write — no separate provider-user key was written or rolled back.
    expect(writeCount).toBe(1)
    expect(http.getSessionOidcUser(session.id)).toBe('old-provider-user')
    expect(http.getOidcToken()).toBe('initial-token')
  })

  it('preserves the stored OIDC provider snapshot when updating only the token', async () => {
    const stored: Record<string, string> = {}
    stub({}, stored)
    const http = await import('../http-client')
    const session = http.commitOidcSession({
      accessToken: 'initial-token',
      expiresAt: Math.floor(Date.now() / 1000) + 600,
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: 'fixture-principal',
      providerUser: 'saved-provider-user',
    })

    expect(
      http.setOidcToken(
        'updated-token',
        Math.floor(Date.now() / 1000) + 1200,
        session.id
      )
    ).toBe(true)

    expect(http.getOidcToken()).toBe('updated-token')
    expect(http.getSessionOidcUser(session.id)).toBe('saved-provider-user')
  })

  it('keeps renewed OIDC credential and provider snapshot when a session subscriber throws', async () => {
    const stored: Record<string, string> = {}
    stub({}, stored)
    const http = await import('../http-client')
    const session = http.commitOidcSession({
      accessToken: 'initial-token',
      expiresAt: Math.floor(Date.now() / 1000) + 600,
      target: { server: 'https://app.example.org', tenant: 'default' },
      principal: 'fixture-principal',
      providerUser: 'old-provider-user',
    })

    const unsubscribe = http.subscribeAuthSession(() => {
      throw new Error('subscriber failure')
    })
    try {
      expect(() =>
        http.updateOidcSessionRenewal(
          session.id,
          'new-token',
          Math.floor(Date.now() / 1000) + 1200,
          'new-provider-user'
        )
      ).toThrow('subscriber failure')
    } finally {
      unsubscribe()
    }

    expect(http.getSessionOidcUser(session.id)).toBe('new-provider-user')
    expect(http.getOidcToken()).toBe('new-token')
  })
})
