/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { getDelinquencyBucket } = vi.hoisted(() => ({
  getDelinquencyBucket: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  DelinquencyRangeAndBucketsManagementApi: class {
    getDelinquencyBucket = getDelinquencyBucket
  },
}))

import ViewDelinquencyBucket from '../ViewDelinquencyBucket'

const renderBucket = (ranges: object[]) => {
  getDelinquencyBucket.mockResolvedValue({
    data: { id: 1, name: 'Standard loans', ranges },
  })
  render(
    <MemoryRouter initialEntries={['/buckets/1']}>
      <Routes>
        <Route path="/buckets/:id" element={<ViewDelinquencyBucket />} />
      </Routes>
    </MemoryRouter>
  )
}

const cellsOf = async (classification: string) => {
  const row = (await screen.findByText(classification)).closest('tr')
  return Array.from(row?.cells ?? []).map(cell => cell.textContent)
}

describe('ViewDelinquencyBucket ranges', () => {
  afterEach(() => {
    cleanup()
  })

  it('lists every range of the bucket', async () => {
    renderBucket([
      {
        id: 1,
        classification: 'Early arrears',
        minimumAgeDays: 1,
        maximumAgeDays: 30,
      },
      {
        id: 2,
        classification: 'Late arrears',
        minimumAgeDays: 31,
        maximumAgeDays: 60,
      },
    ])

    expect(await cellsOf('Early arrears')).toEqual(['Early arrears', '1', '30'])
    expect(await cellsOf('Late arrears')).toEqual(['Late arrears', '31', '60'])
  })

  it('shows a dash only when a day is missing, not when it is 0', async () => {
    renderBucket([{ id: 1, classification: 'Current', minimumAgeDays: 0 }])

    expect(await cellsOf('Current')).toEqual(['Current', '0', '-'])
  })
})
