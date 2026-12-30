/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { configureStore } from '@reduxjs/toolkit'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  filterOptionsByPermission,
  type DropdownOption,
} from '@/components/custom/navbar/dropdown-options'
import centersLocale from '@/locales/en-US/centers.json'

const { retrieveCenter } = vi.hoisted(() => ({
  retrieveCenter: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  CentersApi: class {
    retrieveOne14 = retrieveCenter
    delete10 = vi.fn()
  },
}))

// Render the dropdown options inline using the real permission filter so
// nested "More" menu items can be asserted directly in jsdom.
vi.mock('@/components/custom/navbar/Dropdown', async () => {
  const { useNavigate } = await import('react-router-dom')
  const { usePermissions } = await import('@/hooks/use-permissions')
  return {
    default: function MockDropdown({ options }: { options: DropdownOption[] }) {
      const navigate = useNavigate()
      const { can } = usePermissions()
      const visible = filterOptionsByPermission(options, can)
      return (
        <div data-testid="center-actions-menu">
          {visible.map(option =>
            option.children ? (
              <div key={option.label} data-testid={`submenu-${option.label}`}>
                <span>{option.label}</span>
                {option.children.map(child => (
                  <button
                    key={child.label}
                    type="button"
                    disabled={child.disabled}
                    onClick={() => {
                      if (child.onClick) child.onClick()
                      else if (child.path) navigate(`/${child.path}`)
                    }}
                  >
                    {child.label}
                  </button>
                ))}
              </div>
            ) : (
              <button
                key={option.label}
                type="button"
                disabled={option.disabled}
                onClick={() => {
                  if (option.onClick) option.onClick()
                  else if (option.path) navigate(`/${option.path}`)
                }}
              >
                {option.label}
              </button>
            )
          )}
        </div>
      )
    },
  }
})

import CentersView from '../CentersView'

const CurrentLocation = () => {
  const { pathname } = useLocation()
  return <output data-testid="path">{pathname}</output>
}

const renderCenter = (permissions: string[]) =>
  render(
    <Provider
      store={configureStore({
        reducer: { auth: () => ({ user: { permissions } }) },
      })}
    >
      <MemoryRouter initialEntries={['/centers/4/general']}>
        <CurrentLocation />
        <Routes>
          <Route path="/centers/:id" element={<CentersView />}>
            <Route path="*" element={null} />
          </Route>
          <Route path="/centers/:id/actions/close" element={null} />
        </Routes>
      </MemoryRouter>
    </Provider>
  )

describe('CentersView Close action visibility', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'centers')) {
      i18next.addResourceBundle('en-US', 'centers', centersLocale)
    }
    retrieveCenter.mockReset()
  })

  afterEach(() => {
    cleanup()
  })

  it('shows Close in More menu for a Pending center when user has CLOSE_CENTER', async () => {
    retrieveCenter.mockResolvedValue({
      data: {
        id: 4,
        name: 'Pending Center',
        accountNo: '000000004',
        officeName: 'Head Office',
        active: false,
        status: {
          id: 100,
          code: 'groupingStatusType.pending',
          value: 'Pending',
        },
      },
    })

    renderCenter(['CLOSE_CENTER', 'ASSIGNSTAFF_GROUP'])

    await screen.findByTestId('submenu-More')
    const closeButton = screen.getByRole('button', { name: 'Close' })
    expect(closeButton).toBeTruthy()

    fireEvent.click(closeButton)
    expect(screen.getByTestId('path').textContent).toBe(
      '/centers/4/actions/close'
    )
  })

  it('hides Close in More menu for a Pending center without CLOSE_CENTER', async () => {
    retrieveCenter.mockResolvedValue({
      data: {
        id: 4,
        name: 'Pending Center',
        accountNo: '000000004',
        officeName: 'Head Office',
        active: false,
        status: {
          id: 100,
          code: 'groupingStatusType.pending',
          value: 'Pending',
        },
      },
    })

    renderCenter(['ASSIGNSTAFF_GROUP'])

    await screen.findByTestId('submenu-More')
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
  })

  it('still shows Close in More menu for an Active center with CLOSE_CENTER', async () => {
    retrieveCenter.mockResolvedValue({
      data: {
        id: 4,
        name: 'Active Center',
        accountNo: '000000004',
        officeName: 'Head Office',
        active: true,
        status: {
          id: 300,
          code: 'groupingStatusType.active',
          value: 'Active',
        },
      },
    })

    renderCenter(['CLOSE_CENTER'])

    await screen.findByTestId('submenu-More')
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
  })

  it('hides the actions menu for a Closed center', async () => {
    retrieveCenter.mockResolvedValue({
      data: {
        id: 4,
        name: 'Closed Center',
        accountNo: '000000004',
        officeName: 'Head Office',
        active: false,
        status: {
          id: 600,
          code: 'groupingStatusType.closed',
          value: 'Closed',
        },
      },
    })

    renderCenter(['CLOSE_CENTER'])

    await screen.findByRole('button', { name: 'General' })
    expect(screen.queryByTestId('center-actions-menu')).toBeNull()
  })
})
