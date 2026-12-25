/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { beforeEach, describe, expect, it } from 'vitest'

import { setOidcToken, startOidcSessionIdentity } from '@/lib/http-client'

import {
  captureWizardSession,
  getWizardConfiguration,
  hasWizardSessionChanged,
  isRelevantSessionStorageEvent,
} from '../wizard-session'

describe('wizard-session', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('detects tenant, server, auth token, and user changes', () => {
    localStorage.setItem('mifosToken', 'tok1')
    localStorage.setItem('mifosTenant', 'default')
    localStorage.setItem('mifosServer', 'https://localhost:3000')
    localStorage.setItem(
      'mifosUserDetails',
      JSON.stringify({ userId: 1, username: 'mifos' })
    )
    const snap = captureWizardSession()
    expect(hasWizardSessionChanged(snap)).toBe(false)

    localStorage.setItem('mifosTenant', 'other')
    expect(hasWizardSessionChanged(snap)).toBe(true)
  })

  it('keeps the wizard run valid across routine OIDC renewal and invalidates on new sign-in or sign-out', () => {
    const future = Math.floor(Date.now() / 1000) + 3600
    setOidcToken('oidc-token-1', future)
    startOidcSessionIdentity()
    localStorage.setItem('mifosTenant', 'default')
    localStorage.setItem(
      'mifosUserDetails',
      JSON.stringify({ userId: 7, username: 'admin' })
    )

    const snap = captureWizardSession()
    expect(hasWizardSessionChanged(snap)).toBe(false)

    // Routine silent renewal replaces only the access token and expiry
    setOidcToken('oidc-token-2', future + 3600)
    expect(hasWizardSessionChanged(snap)).toBe(false)

    // A new interactive OIDC sign-in rotates the session identity
    startOidcSessionIdentity()
    expect(hasWizardSessionChanged(snap)).toBe(true)
  })

  it('treats relevant storage events as invalidating', () => {
    expect(
      isRelevantSessionStorageEvent(
        new StorageEvent('storage', { key: 'mifosTenant' })
      )
    ).toBe(true)
    expect(
      isRelevantSessionStorageEvent(
        new StorageEvent('storage', { key: 'mifosOidcSessionId' })
      )
    ).toBe(true)
    expect(
      isRelevantSessionStorageEvent(
        new StorageEvent('storage', { key: 'unrelated_key' })
      )
    ).toBe(false)
    expect(
      isRelevantSessionStorageEvent(new StorageEvent('storage', { key: null }))
    ).toBe(true)
  })

  it('pins getWizardConfiguration to the captured session target, allows OIDC renewal, and refuses stale sessions or HTTP bearer', () => {
    const future = Math.floor(Date.now() / 1000) + 3600
    setOidcToken('secret-oidc', future)
    startOidcSessionIdentity()
    localStorage.setItem('mifosServer', 'https://selected.example.org')
    localStorage.setItem('mifosTenant', 'captured-tenant')
    localStorage.setItem(
      'mifosUserDetails',
      JSON.stringify({ userId: 7, username: 'admin' })
    )

    const snapshot = captureWizardSession()
    const httpsConfig = getWizardConfiguration(snapshot)
    expect(httpsConfig.basePath).toBe(
      'https://selected.example.org/fineract-provider/api'
    )
    expect(httpsConfig.baseOptions?.headers).toMatchObject({
      'Fineract-Platform-TenantId': 'captured-tenant',
      Authorization: 'Bearer secret-oidc',
    })

    // Routine OIDC renewal still works with the pinned configuration
    setOidcToken('renewed-oidc', future + 3600)
    expect(httpsConfig.baseOptions?.headers).toMatchObject({
      'Fineract-Platform-TenantId': 'captured-tenant',
      Authorization: 'Bearer renewed-oidc',
    })

    // Switching server or tenant in another tab blocks sending the credential
    localStorage.setItem('mifosTenant', 'other-tenant')
    expect(() => httpsConfig.baseOptions).toThrow('Wizard session changed')

    // Restore session on an insecure HTTP target -> drops Bearer header
    localStorage.setItem('mifosTenant', 'captured-tenant')
    localStorage.setItem('mifosServer', 'http://insecure.example.org')
    const httpSnapshot = captureWizardSession()
    const httpConfig = getWizardConfiguration(httpSnapshot)
    expect(httpConfig.basePath).toBe(
      'http://insecure.example.org/fineract-provider/api'
    )
    expect(httpConfig.baseOptions?.headers?.Authorization).toBeUndefined()
  })
})
