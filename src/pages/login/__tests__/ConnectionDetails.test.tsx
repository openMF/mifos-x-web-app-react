/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { checkConnection } = vi.hoisted(() => ({ checkConnection: vi.fn() }))

vi.mock('@/lib/fineract-version', () => ({ checkConnection }))

import ConnectionDetails from '@/pages/login/ConnectionDetails'

/** The value shown next to a label in the details list. */
const valueOf = (label: string) =>
  screen.getByText(label).nextElementSibling?.textContent

const statusText = () => screen.getByRole('status').textContent

describe('ConnectionDetails', () => {
  beforeEach(() => {
    checkConnection.mockReset()
  })
  afterEach(() => cleanup())

  it('shows the server and tenant it was given, and the web app version', () => {
    checkConnection.mockReturnValue(new Promise(() => undefined))

    render(
      <ConnectionDetails server="https://bank.example.org" tenant="tenant2" />
    )

    // Without the protocol, as in the Angular web app; the tooltip has it.
    expect(valueOf('Server')).toBe('bank.example.org')
    expect(
      screen.getByText('Server').nextElementSibling?.getAttribute('title')
    ).toBe('https://bank.example.org')
    expect(valueOf('Tenant')).toBe('tenant2')
    expect(valueOf('Mifos WebApp')).toContain(__APP_VERSION__)
    expect(checkConnection).toHaveBeenCalledWith('https://bank.example.org')
  })

  it('says it is checking until the server answers, then shows its version', async () => {
    let answer: (status: unknown) => void = () => undefined
    checkConnection.mockReturnValue(new Promise(resolve => (answer = resolve)))

    render(
      <ConnectionDetails server="https://bank.example.org" tenant="default" />
    )

    expect(statusText()).toContain('Checking connection')
    expect(valueOf('Apache Fineract')).toBe('—')

    answer({
      reachable: true,
      fineract: { version: '1.16.0', hash: '1a2b3c4' },
    })

    expect(await screen.findByText('Server reachable')).toBeTruthy()
    expect(valueOf('Apache Fineract')).toBe('1.16.0 - 1a2b3c4')
  })

  it('says the server is unreachable and shows no Fineract version', async () => {
    checkConnection.mockResolvedValue({ reachable: false, fineract: null })

    render(
      <ConnectionDetails server="https://down.example.org" tenant="default" />
    )

    expect(await screen.findByText('Server unreachable')).toBeTruthy()
    expect(valueOf('Apache Fineract')).toBe('—')
  })

  it('checks again when another server is chosen, without showing the old answer', async () => {
    checkConnection.mockResolvedValueOnce({
      reachable: true,
      fineract: { version: '1.16.0', hash: '' },
    })
    const { rerender } = render(
      <ConnectionDetails server="https://first.example.org" tenant="default" />
    )
    expect(await screen.findByText('Server reachable')).toBeTruthy()

    let answer: (status: unknown) => void = () => undefined
    checkConnection.mockReturnValueOnce(
      new Promise(resolve => (answer = resolve))
    )
    rerender(
      <ConnectionDetails server="https://second.example.org" tenant="default" />
    )

    expect(checkConnection).toHaveBeenLastCalledWith(
      'https://second.example.org'
    )
    expect(statusText()).toContain('Checking connection')
    expect(valueOf('Apache Fineract')).toBe('—')

    answer({ reachable: false, fineract: null })
    expect(await screen.findByText('Server unreachable')).toBeTruthy()
  })

  it('checks afresh when going back to a server before the other one answered', async () => {
    checkConnection.mockResolvedValueOnce({
      reachable: true,
      fineract: { version: '1.16.0', hash: '' },
    })
    const { rerender } = render(
      <ConnectionDetails server="https://first.example.org" tenant="default" />
    )
    expect(await screen.findByText('Server reachable')).toBeTruthy()

    // The second server never answers before the user goes back.
    checkConnection.mockReturnValueOnce(new Promise(() => undefined))
    rerender(
      <ConnectionDetails server="https://second.example.org" tenant="default" />
    )

    let answer: (status: unknown) => void = () => undefined
    checkConnection.mockReturnValueOnce(
      new Promise(resolve => (answer = resolve))
    )
    rerender(
      <ConnectionDetails server="https://first.example.org" tenant="default" />
    )

    expect(checkConnection).toHaveBeenCalledTimes(3)
    expect(statusText()).toContain('Checking connection')
    expect(valueOf('Apache Fineract')).toBe('—')

    answer({ reachable: false, fineract: null })
    expect(await screen.findByText('Server unreachable')).toBeTruthy()
  })
})
