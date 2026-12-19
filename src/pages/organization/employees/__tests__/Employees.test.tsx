/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { retrieveAll16 } = vi.hoisted(() => ({ retrieveAll16: vi.fn() }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  StaffApi: class {
    retrieveAll16 = retrieveAll16
  },
}))

import Employees from '../Employees'

const CurrentPath = () => <div data-testid="path">{useLocation().pathname}</div>

describe('Employees', () => {
  afterEach(() => cleanup())

  it('opens the Employees bulk import page from Import Employees', async () => {
    retrieveAll16.mockResolvedValue({ data: [] })

    render(
      <MemoryRouter initialEntries={['/organization/employees']}>
        <Routes>
          <Route path="/organization/employees" element={<Employees />} />
          <Route path="*" element={<CurrentPath />} />
        </Routes>
      </MemoryRouter>
    )

    fireEvent.click(
      await screen.findByRole('button', { name: /Import Employees/ })
    )

    expect(screen.getByTestId('path').textContent).toBe(
      '/organization/bulk-import/employees'
    )
  })
})
