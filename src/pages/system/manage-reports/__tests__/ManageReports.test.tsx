/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { retrieveReportList } = vi.hoisted(() => ({
  retrieveReportList: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ReportsApi: class {
    retrieveReportList = retrieveReportList
  },
}))

import ManageReports from '../ManageReports'

describe('ManageReports', () => {
  afterEach(() => cleanup())

  it('shows a dash, not "undefined", for a report without a sub type', async () => {
    retrieveReportList.mockResolvedValue({
      data: [
        {
          id: 1,
          reportName: 'Client Listing',
          reportType: 'Table',
          reportCategory: 'Client',
          coreReport: true,
          useReport: true,
        },
        {
          id: 2,
          reportName: 'Loans by Officer',
          reportType: 'Chart',
          reportSubType: 'Bar',
          reportCategory: 'Loan',
          coreReport: false,
          useReport: true,
        },
      ],
    })

    render(
      <MemoryRouter>
        <ManageReports />
      </MemoryRouter>
    )

    const tableRow = (await screen.findByText('Client Listing')).closest('tr')!
    expect(within(tableRow).queryByText('undefined')).toBeNull()
    expect(within(tableRow).getAllByText('—')).toHaveLength(1)

    const chartRow = screen.getByText('Loans by Officer').closest('tr')!
    expect(within(chartRow).getByText('Bar')).toBeTruthy()
  })
})
