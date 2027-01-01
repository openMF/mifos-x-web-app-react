/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { getMock } = vi.hoisted(() => ({ getMock: vi.fn() }))

vi.mock('@/lib/axios', () => ({ default: { get: getMock } }))

import SchedulerJobHistory from '../SchedulerJobHistory'

describe('SchedulerJobHistory', () => {
  afterEach(() => {
    cleanup()
  })

  it('shows the version of a run and opens its full error log', async () => {
    getMock.mockImplementation((url: string) =>
      Promise.resolve({
        data: url.endsWith('runhistory')
          ? {
              totalFilteredRecords: 1,
              pageItems: [
                {
                  id: 1,
                  version: 7,
                  status: 'failed',
                  jobRunErrorLog: 'java.lang.IllegalStateException at Line 1',
                },
              ],
            }
          : { jobId: 3, displayName: 'Broken' },
      })
    )
    render(
      <MemoryRouter initialEntries={['/system/jobs/3/history']}>
        <Routes>
          <Route
            path="/system/jobs/:id/history"
            element={<SchedulerJobHistory />}
          />
        </Routes>
      </MemoryRouter>
    )

    expect(await screen.findByText('7')).toBeTruthy()
    const opener = screen.getByRole('button', { name: /view error log of/i })
    fireEvent.click(opener)

    expect(screen.getByRole('dialog').textContent).toContain(
      'java.lang.IllegalStateException at Line 1'
    )

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await waitFor(() => expect(document.activeElement).toBe(opener))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
