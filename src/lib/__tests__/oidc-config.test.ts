/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'

interface EnvOverrides {
  oidcEnabled?: boolean
  oidcBaseUrl?: string
  oidcClientId?: string
  oidcApiUrl?: string
  oidcFrontendUrl?: string
  apiUrl?: string
}

async function setup(options?: {
  env?: EnvOverrides
  origin?: string
  pathname?: string
  framed?: boolean | 'throw'
}) {
  vi.resetModules()

  const envConfig = {
    oidcEnabled: true,
    oidcBaseUrl: 'https://auth.example.org/realms/mifos',
    oidcClientId: 'mifos-web',
    oidcApiUrl: 'https://plugin.example.org/fineract-provider',
    oidcFrontendUrl: '',
    apiUrl: 'https://fineract.example.org',
    ...options?.env,
  }

  const replaceState = vi.fn()
  const store: Record<string, string> = {}
  const storage = {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => {
      store[k] = v
    },
    removeItem: (k: string) => {
      delete store[k]
    },
    clear: () => {
      for (const k of Object.keys(store)) delete store[k]
    },
    key: (i: number) => Object.keys(store)[i] ?? null,
    get length() {
      return Object.keys(store).length
    },
  }

  const fakeSelf = {}
  const fakeWin: Record<string, unknown> = {
    location: {
      origin: options?.origin ?? 'https://app.example.org',
      pathname: options?.pathname ?? '/callback',
    },
    localStorage: storage,
    history: { replaceState },
    self: fakeSelf,
  }

  if (options?.framed === 'throw') {
    Object.defineProperty(fakeWin, 'top', {
      get() {
        throw new Error('SecurityError: cross-origin frame')
      },
    })
  } else if (options?.framed === true) {
    fakeWin.top = {}
  } else {
    fakeWin.top = fakeSelf
  }

  vi.stubGlobal('window', fakeWin)
  vi.stubGlobal('localStorage', storage)
  vi.stubGlobal('document', { title: 'Mifos X' })
  vi.doMock('@/lib/env-config', () => ({ envConfig }))

  const mod = await import('../oidc-config')
  return { mod, replaceState, envConfig }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.doUnmock('@/lib/env-config')
})

describe('isOidcUsable', () => {
  it('returns false without logging an error when OIDC is disabled', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { mod } = await setup({ env: { oidcEnabled: false } })

    expect(mod.isOidcUsable()).toBe(false)
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('returns false when oidcBaseUrl or oidcClientId is missing', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const missingBase = await setup({ env: { oidcBaseUrl: '' } })
    expect(missingBase.mod.isOidcUsable()).toBe(false)

    const missingClient = await setup({ env: { oidcClientId: '' } })
    expect(missingClient.mod.isOidcUsable()).toBe(false)

    expect(errorSpy).toHaveBeenCalledTimes(2)
  })

  it('returns false when oidcApiUrl is missing', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { mod } = await setup({ env: { oidcApiUrl: '' } })

    expect(mod.isOidcUsable()).toBe(false)
    expect(errorSpy).toHaveBeenCalled()
  })

  it('returns false when oidcBaseUrl or redirectUri is non-HTTPS outside localhost', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const badProvider = await setup({
      env: { oidcBaseUrl: 'http://auth.example.org' },
    })
    expect(badProvider.mod.isOidcUsable()).toBe(false)

    const badRedirect = await setup({
      origin: 'http://app.example.org',
      env: { oidcFrontendUrl: '' },
    })
    expect(badRedirect.mod.isOidcUsable()).toBe(false)

    const badConfiguredRedirect = await setup({
      env: { oidcFrontendUrl: 'http://app.example.org' },
    })
    expect(badConfiguredRedirect.mod.isOidcUsable()).toBe(false)

    expect(errorSpy).toHaveBeenCalledTimes(3)
  })

  it('returns false when apiUrl or oidcApiUrl is non-HTTPS outside localhost', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const badApi = await setup({
      env: { apiUrl: 'http://fineract.example.org' },
    })
    expect(badApi.mod.isOidcUsable()).toBe(false)

    const badPlugin = await setup({
      env: { oidcApiUrl: 'http://plugin.example.org' },
    })
    expect(badPlugin.mod.isOidcUsable()).toBe(false)

    expect(errorSpy).toHaveBeenCalledTimes(2)
  })

  it('returns true when all OIDC settings and URLs are valid HTTPS', async () => {
    const { mod } = await setup()
    expect(mod.isOidcUsable()).toBe(true)
  })

  it('allows relative apiUrl (reverse-proxy mode) and path-only oidcFrontendUrl on HTTPS', async () => {
    const { mod } = await setup({
      env: {
        apiUrl: '',
        oidcApiUrl: '/fineract-provider',
        oidcFrontendUrl: '/mifos/',
      },
    })
    expect(mod.isOidcUsable()).toBe(true)
  })
})

describe('getOidcUserManager', () => {
  it('returns null and caches result when OIDC is unusable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { mod, envConfig } = await setup({ env: { oidcEnabled: false } })

    expect(mod.getOidcUserManager()).toBeNull()

    // Mutating envConfig afterwards still returns cached null
    envConfig.oidcEnabled = true
    expect(mod.getOidcUserManager()).toBeNull()
  })

  it('constructs a singleton UserManager with expected settings and resolved redirect URIs', async () => {
    const { mod } = await setup({
      origin: 'https://app.example.org',
      env: { oidcFrontendUrl: '/mifos/' },
    })

    const first = mod.getOidcUserManager()
    const second = mod.getOidcUserManager()

    expect(first).not.toBeNull()
    expect(first).toBe(second)
    expect(first?.settings.authority).toBe(
      'https://auth.example.org/realms/mifos'
    )
    expect(first?.settings.client_id).toBe('mifos-web')
    expect(first?.settings.redirect_uri).toBe(
      'https://app.example.org/mifos/callback'
    )
    expect(first?.settings.post_logout_redirect_uri).toBe(
      'https://app.example.org/mifos/login'
    )
    expect(first?.settings.response_type).toBe('code')
    expect(first?.settings.scope).toBe('openid profile email offline_access')
    // PR #395 drives renewal from oidc-session.ts with session-id binding.
    expect(first?.settings.automaticSilentRenew).toBe(false)
  })

  it('falls back to window.location.origin if oidcFrontendUrl is malformed', async () => {
    const { mod } = await setup({
      origin: 'https://app.example.org',
      env: { oidcFrontendUrl: 'http://[invalid' },
    })

    const manager = mod.getOidcUserManager()
    expect(manager?.settings.redirect_uri).toBe(
      'https://app.example.org/callback'
    )
    expect(manager?.settings.post_logout_redirect_uri).toBe(
      'https://app.example.org/login'
    )
  })
})

describe('isSilentRenewFrame', () => {
  it('returns false in top-level window', async () => {
    const { mod } = await setup({ framed: false })
    expect(mod.isSilentRenewFrame()).toBe(false)
  })

  it('returns true when inside an iframe', async () => {
    const { mod } = await setup({ framed: true })
    expect(mod.isSilentRenewFrame()).toBe(true)
  })

  it('returns true when cross-origin frame access throws', async () => {
    const { mod } = await setup({ framed: 'throw' })
    expect(mod.isSilentRenewFrame()).toBe(true)
  })
})

describe('getOidcProviderProps', () => {
  it('returns undefined userManager when OIDC is unusable', async () => {
    const { mod } = await setup({ env: { oidcEnabled: false }, framed: false })
    const props = mod.getOidcProviderProps()

    expect(props.userManager).toBeUndefined()
    expect(props.skipSigninCallback).toBe(false)
  })

  it('wires shared userManager, skipSigninCallback, and onSigninCallback', async () => {
    const { mod, replaceState } = await setup({
      framed: true,
      pathname: '/callback',
    })
    const props = mod.getOidcProviderProps()

    expect(props.userManager).toBe(mod.getOidcUserManager())
    expect(props.skipSigninCallback).toBe(true)

    props.onSigninCallback?.(undefined)
    expect(replaceState).toHaveBeenCalledWith({}, 'Mifos X', '/callback')
  })
})
