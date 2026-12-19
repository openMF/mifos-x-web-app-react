/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'

const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock('axios', () => ({
  default: {
    get,
    isAxiosError: (e: unknown) =>
      (e as { isAxiosError?: boolean } | null)?.isAxiosError === true,
  },
}))

vi.mock('@/lib/http-client', () => ({
  getServerUrl: () => 'https://stored.example.org',
}))

const { envConfig } = vi.hoisted(() => ({
  envConfig: { apiProvider: '/fineract-provider' },
}))

vi.mock('@/lib/env-config', () => ({ envConfig }))

import { checkConnection, fetchFineractVersion } from '../fineract-version'

const info = (version: string, commit: unknown) => ({
  data: { git: { build: { version }, commit: { id: commit } } },
})

/** What axios rejects with: an answer with that status, or none at all. */
const failure = (status?: number) => ({
  isAxiosError: true,
  response: status ? { status } : undefined,
})

describe('fetchFineractVersion', () => {
  beforeEach(() => {
    get.mockReset()
  })

  it('asks the server the app is using when none is given', async () => {
    get.mockResolvedValue(info('1.16.0', { abbrev: '1a2b3c4' }))

    expect(await fetchFineractVersion()).toEqual({
      version: '1.16.0',
      hash: '1a2b3c4',
    })
    expect(get.mock.calls[0][0]).toBe(
      'https://stored.example.org/fineract-provider/actuator/info'
    )
  })

  it('asks the given server, and keeps a snapshot version whole', async () => {
    get.mockResolvedValue(info('1.16.0-SNAPSHOT', '9f8e7d6'))

    expect(await fetchFineractVersion('https://chosen.example.org')).toEqual({
      version: '1.16.0-SNAPSHOT',
      hash: '9f8e7d6',
    })
    expect(get.mock.calls[0][0]).toBe(
      'https://chosen.example.org/fineract-provider/actuator/info'
    )
  })

  it('asks under the configured API prefix', async () => {
    get.mockResolvedValue(info('1.16.0', '9f8e7d6'))
    envConfig.apiProvider = '/fineract/'

    try {
      await fetchFineractVersion('https://chosen.example.org')
    } finally {
      envConfig.apiProvider = '/fineract-provider'
    }

    expect(get.mock.calls[0][0]).toBe(
      'https://chosen.example.org/fineract/actuator/info'
    )
  })

  it('leaves the version empty when the server does not report one', async () => {
    get.mockResolvedValue({ data: {} })

    expect(await fetchFineractVersion()).toEqual({ version: '', hash: '' })
  })

  it('rejects a page that did not come from Fineract', async () => {
    get.mockResolvedValue({ data: '<!doctype html><title>Mifos</title>' })

    await expect(fetchFineractVersion()).rejects.toThrow(
      'did not come from Fineract'
    )
  })
})

describe('checkConnection', () => {
  beforeEach(() => {
    get.mockReset()
  })

  it('reports a reachable server with its version', async () => {
    get.mockResolvedValue(info('1.16.0', { abbrev: '1a2b3c4' }))

    expect(await checkConnection('https://chosen.example.org')).toEqual({
      reachable: true,
      fineract: { version: '1.16.0', hash: '1a2b3c4' },
    })
    // A server that never answers must not leave the page checking for ever.
    expect(get.mock.calls[0][1].timeout).toBeGreaterThan(0)
  })

  it('counts a 4xx answer as reachable, with no version', async () => {
    get.mockRejectedValue(failure(404))

    expect(await checkConnection('https://chosen.example.org')).toEqual({
      reachable: true,
      fineract: null,
    })
  })

  it('counts a page that is not from Fineract as unreachable', async () => {
    // What the web app's own server returns for a path it does not pass on.
    get.mockResolvedValue({ data: '<!doctype html><title>Mifos</title>' })

    expect(await checkConnection('https://chosen.example.org')).toEqual({
      reachable: false,
      fineract: null,
    })
  })

  it.each([
    ['a 5xx answer', failure(503)],
    ['no answer', failure()],
    ['any other failure', new Error('boom')],
  ])('counts %s as unreachable', async (_case, error) => {
    get.mockRejectedValue(error)

    expect(await checkConnection('https://chosen.example.org')).toEqual({
      reachable: false,
      fineract: null,
    })
  })
})
