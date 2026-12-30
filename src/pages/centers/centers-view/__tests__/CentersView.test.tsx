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

import centersLocale from '@/locales/en-US/centers.json'

const { retrieveCenter, fetchDatatablesFor } = vi.hoisted(() => ({
  retrieveCenter: vi.fn(),
  fetchDatatablesFor: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  CentersApi: class {
    retrieveOne14 = retrieveCenter
    delete10 = vi.fn()
  },
}))
vi.mock('@/lib/datatables-api', () => ({
  fetchDatatablesFor,
  formatDatatableLabel: (name: string) =>
    name
      .replace(/[_\s]+/g, ' ')
      .trim()
      .replace(/\b\w/g, character => character.toUpperCase()),
}))

import CentersView from '../CentersView'

const CurrentLocation = () => {
  const { pathname } = useLocation()
  return <output data-testid="path">{pathname}</output>
}

const renderCenter = (initialEntry = '/centers/4/general') =>
  render(
    <Provider
      store={configureStore({ reducer: { auth: () => ({ user: null }) } })}
    >
      <MemoryRouter initialEntries={[initialEntry]}>
        <CurrentLocation />
        <Routes>
          <Route path="/centers/:id" element={<CentersView />}>
            <Route path="*" element={null} />
          </Route>
        </Routes>
      </MemoryRouter>
    </Provider>
  )

describe('CentersView dynamic data table tabs', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'centers')) {
      i18next.addResourceBundle('en-US', 'centers', centersLocale)
    }
    retrieveCenter.mockReset().mockResolvedValue({
      data: {
        id: 4,
        name: 'test11',
        accountNo: '000000004',
        officeName: 'Head Office',
        active: true,
        status: { id: 300, code: 'groupingStatusType.active', value: 'Active' },
      },
    })
    fetchDatatablesFor.mockReset()
  })

  afterEach(() => {
    cleanup()
  })

  it('fetches m_center data tables and renders them after General and Notes', async () => {
    fetchDatatablesFor.mockResolvedValue([
      { registeredTableName: 'gsoc_check_center' },
      { registeredTableName: 'extra info 100%' },
    ])

    renderCenter()

    const datatableTab = await screen.findByRole('button', {
      name: 'Gsoc Check Center',
    })
    expect(fetchDatatablesFor).toHaveBeenCalledWith('m_center')

    const tabLabels = screen
      .getAllByRole('button')
      .map(button => button.textContent?.trim())
      .filter(Boolean)
    expect(tabLabels.slice(-4)).toEqual([
      'General',
      'Notes',
      'Gsoc Check Center',
      'Extra Info 100%',
    ])

    fireEvent.click(datatableTab)
    expect(screen.getByTestId('path').textContent).toBe(
      '/centers/4/datatables/gsoc_check_center'
    )

    fireEvent.click(screen.getByRole('button', { name: 'Extra Info 100%' }))
    expect(screen.getByTestId('path').textContent).toBe(
      `/centers/4/datatables/${encodeURIComponent('extra info 100%')}`
    )
  })

  it('keeps General and Notes when no data tables are registered or loading fails', async () => {
    fetchDatatablesFor.mockRejectedValue(new Error('500'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    renderCenter()

    await screen.findByRole('button', { name: 'General' })
    expect(screen.getByRole('button', { name: 'Notes' })).toBeTruthy()
    expect(fetchDatatablesFor).toHaveBeenCalledWith('m_center')
  })
})
