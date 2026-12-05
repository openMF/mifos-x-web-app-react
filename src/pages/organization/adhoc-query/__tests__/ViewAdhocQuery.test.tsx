/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

const { retrieveAdHocQueryMock } = vi.hoisted(() => ({
  retrieveAdHocQueryMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  AdhocQueryApiApi: class {
    retrieveAdHocQuery = retrieveAdHocQueryMock
    deleteAdHocQuery = vi.fn()
  },
}))

import ViewAdhocQuery from '../ViewAdhocQuery'

function CurrentPath() {
  return <div data-testid="current-path">{useLocation().pathname}</div>
}

describe('ViewAdhocQuery', () => {
  it('goes back to the Adhoc Query list', async () => {
    retrieveAdHocQueryMock.mockResolvedValue({
      data: { id: 5, name: 'Overdue loans', query: 'select 1' },
    })

    render(
      <MemoryRouter initialEntries={['/organization/adhoc-query/5']}>
        <CurrentPath />
        <Routes>
          <Route
            path="/organization/adhoc-query"
            element={<div>Adhoc Query list</div>}
          />
          <Route
            path="/organization/adhoc-query/:id"
            element={<ViewAdhocQuery />}
          />
        </Routes>
      </MemoryRouter>
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Back' }))

    expect(screen.getByTestId('current-path').textContent).toBe(
      '/organization/adhoc-query'
    )
    expect(screen.queryByText('Adhoc Query list')).not.toBeNull()
  })
})
