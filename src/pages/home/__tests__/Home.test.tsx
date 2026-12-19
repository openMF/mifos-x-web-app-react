/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { StrictMode } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import defaultHome from '@/assets/images/default_home.png'
import { resetHomeWarning } from '@/lib/home-warning'
import Home from '../Home'

const session = vi.hoisted(() => ({ username: 'mifos', tenant: 'default' }))
vi.mock('@/app/hook', () => ({
  useAppSelector: (select: (state: unknown) => unknown) =>
    select({ auth: { user: { username: session.username } } }),
}))
vi.mock('@/lib/http-client', () => ({
  getTenantId: () => session.tenant,
  getSignedInUser: () => null,
}))
vi.mock('../ActivitySearch', () => ({ default: () => null }))

const renderHome = () =>
  render(
    <StrictMode>
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    </StrictMode>
  )

beforeEach(() => {
  session.username = 'mifos'
  session.tenant = 'default'
  sessionStorage.clear()
  resetHomeWarning()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Home', () => {
  it('welcomes the signed-in user to the selected tenant', () => {
    renderHome()
    expect(screen.getByText('Welcome mifos to Default!')).toBeTruthy()
  })

  it('uses the default image when a tenant has no home image', () => {
    session.username = 'teller'
    session.tenant = 'community'
    renderHome()
    expect(screen.getByText('Welcome teller to Community!')).toBeTruthy()
    const image = screen.getByAltText('Community home')
    expect(image.getAttribute('src')).toBe(defaultHome)
    fireEvent.error(image)
    expect(image.getAttribute('src')).toBe(defaultHome)
  })

  it('suppresses the warning on remount when storage reads work but writes fail', () => {
    const write = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new DOMException('Storage full', 'QuotaExceededError')
      })
    const first = renderHome()
    expect(screen.getByRole('alertdialog')).toBeTruthy()
    expect(write).toHaveBeenCalledWith('mifosHomeWarningShown', 'true')
    expect(sessionStorage.getItem('mifosHomeWarningShown')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    first.unmount()

    renderHome()
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('honors an existing stored warning flag', () => {
    sessionStorage.setItem('mifosHomeWarningShown', 'true')
    renderHome()
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('shows the warning once across Home remounts, then again after a new login', () => {
    const first = renderHome()
    expect(screen.getByRole('alertdialog')).toBeTruthy()
    expect(
      screen.getByText(/This system is for authorized use only/)
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    first.unmount()

    const second = renderHome()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    second.unmount()

    resetHomeWarning()
    renderHome()
    expect(screen.getByRole('alertdialog')).toBeTruthy()
  })
})
