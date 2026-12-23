/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import commonEn from '@/locales/en-US/common.json'

const { permState } = vi.hoisted(() => ({
  permState: { permissions: ['ALL_FUNCTIONS'] as string[] },
}))

vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({
    permissions: permState.permissions,
    can: (perm?: string) => {
      if (!perm) return true
      if (permState.permissions.includes('ALL_FUNCTIONS')) return true
      if (
        permState.permissions.includes('ALL_FUNCTIONS_READ') &&
        perm.startsWith('READ_')
      ) {
        return true
      }
      return permState.permissions.includes(perm)
    },
  }),
}))

vi.mock('@/hooks/use-logout', () => ({
  useLogout: () => vi.fn(),
}))

vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ isDark: false, setTheme: vi.fn() }),
}))

vi.mock('@/components/ui/sidebar', () => ({
  SidebarTrigger: () => <button type="button">Sidebar</button>,
}))

vi.mock('@/components/custom/navbar/Dropdown', () => ({
  default: ({ name }: { name: string }) => (
    <button type="button">{name}</button>
  ),
}))

vi.mock('@/components/custom/language-switcher/LanguageSwitcher', () => ({
  LanguageSwitcher: () => <span>Lang</span>,
}))

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  TooltipTrigger: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
  TooltipContent: () => null,
}))

import MfNavbar from '@/components/custom/navbar/MfNavbar'

describe('MfNavbar Configuration Wizard entry', () => {
  beforeAll(() => {
    i18next.addResourceBundle('en-US', 'common', commonEn, true, true)
  })

  afterEach(() => {
    cleanup()
    permState.permissions = ['ALL_FUNCTIONS']
  })

  it('sets aria-current="page" on /configuration-wizard overview only and keeps active styling on child routes', () => {
    render(
      <MemoryRouter initialEntries={['/configuration-wizard']}>
        <MfNavbar />
      </MemoryRouter>
    )

    const overviewLink = screen.getByRole('link', {
      name: /Configuration Wizard/i,
    })
    expect(overviewLink.getAttribute('aria-current')).toBe('page')
    expect(overviewLink.className).toContain('bg-[#0b5c93]')

    cleanup()

    render(
      <MemoryRouter initialEntries={['/configuration-wizard/offices']}>
        <MfNavbar />
      </MemoryRouter>
    )

    const childLink = screen.getByRole('link', {
      name: /Configuration Wizard/i,
    })
    expect(childLink.getAttribute('aria-current')).toBeNull()
    expect(childLink.className).toContain('bg-[#0b5c93]')

    cleanup()

    render(
      <MemoryRouter initialEntries={['/configuration-wizard/summary']}>
        <MfNavbar />
      </MemoryRouter>
    )

    const summaryLink = screen.getByRole('link', {
      name: /Configuration Wizard/i,
    })
    expect(summaryLink.getAttribute('aria-current')).toBeNull()
    expect(summaryLink.className).toContain('bg-[#0b5c93]')
  })

  it('hides the Configuration Wizard link from desktop and compact menus when READ_CONFIG_WIZARD is denied', () => {
    permState.permissions = ['READ_OFFICE']
    render(
      <MemoryRouter initialEntries={['/home']}>
        <MfNavbar />
      </MemoryRouter>
    )

    expect(
      screen.queryByRole('link', { name: /Configuration Wizard/i })
    ).toBeNull()

    fireEvent.click(
      screen.getByRole('button', { name: /Open navigation menu/i })
    )
    expect(
      screen.queryByRole('menuitem', { name: /Configuration Wizard/i })
    ).toBeNull()
    expect(
      screen.queryByRole('button', { name: /Configuration Wizard/i })
    ).toBeNull()
  })
})
