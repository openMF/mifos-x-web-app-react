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
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter } from 'react-router-dom'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import accountingLocale from '@/locales/en-US/accounting.json'
import organizationLocale from '@/locales/en-US/organization.json'

const { retrieveAdHocSearchQueryTemplate, advancedSearch } = vi.hoisted(() => ({
  retrieveAdHocSearchQueryTemplate: vi.fn(),
  advancedSearch: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  SearchAPIApi: class {
    retrieveAdHocSearchQueryTemplate = retrieveAdHocSearchQueryTemplate
    advancedSearch = advancedSearch
  },
}))

vi.mock('@/components/custom/select/AppSelect', () => ({
  default: ({
    selectLabel,
    selectValue,
    selectOnChange,
    selectOptions,
  }: {
    selectLabel: string
    selectValue: string
    selectOnChange: (val: string) => void
    selectOptions: { id: number | string; name: string }[]
  }) => (
    <select
      aria-label={selectLabel}
      value={selectValue}
      onChange={e => selectOnChange(e.target.value)}
    >
      <option value="">Select</option>
      {selectOptions.map(opt => (
        <option key={opt.id} value={String(opt.id)}>
          {opt.name}
        </option>
      ))}
    </select>
  ),
}))

import FundMapping from '../FundMapping'

const ROWS = [
  {
    officeName: 'Head Office',
    loanProductName: 'Micro Business Loan',
    count: 2,
    loanOutStanding: 12500.5,
    percentage: 80.25,
  },
  {
    officeName: 'North Branch',
    loanProductName: 'Education Loan',
    count: 11,
    loanOutStanding: 900,
    percentage: 9,
  },
]

/** The first cell of every body row, in the order shown */
const firstCells = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map(row => within(row).getAllByRole('cell')[0].textContent)

const openForm = async () => {
  render(
    <MemoryRouter>
      <FundMapping />
    </MemoryRouter>
  )
  await waitFor(() =>
    expect(retrieveAdHocSearchQueryTemplate).toHaveBeenCalled()
  )
}

const fillDates = () => {
  fireEvent.change(screen.getByLabelText('Date Type*'), {
    target: { value: 'disbursalDate' },
  })
  fireEvent.change(screen.getByLabelText('From Date*'), {
    target: { value: '2026-01-01' },
  })
  fireEvent.change(screen.getByLabelText('To Date*'), {
    target: { value: '2026-01-31' },
  })
}

const summaryButton = () => screen.getByRole('button', { name: 'Summary' })

describe('FundMapping', () => {
  beforeAll(() => {
    i18next.addResourceBundle('en-US', 'organization', organizationLocale)
    i18next.addResourceBundle('en-US', 'accounting', accountingLocale)
  })

  beforeEach(() => {
    retrieveAdHocSearchQueryTemplate.mockResolvedValue({
      data: { loanProducts: [], offices: [{ id: 1, name: 'Head Office' }] },
    })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('shows the summary in place of the form, and the same form again from Parameters', async () => {
    advancedSearch.mockResolvedValue({ data: ROWS })
    await openForm()
    fillDates()
    fireEvent.click(summaryButton())

    const row = (await screen.findByText('Micro Business Loan')).closest('tr')!
    expect(
      within(row)
        .getAllByRole('cell')
        .map(cell => cell.textContent)
    ).toEqual(['Head Office', 'Micro Business Loan', '2', '12,500.50', '80.25'])
    expect(screen.queryByLabelText('From Date*')).toBeNull()
    expect(advancedSearch).toHaveBeenCalledWith(
      expect.objectContaining({
        entities: ['loans'],
        loanDateOption: 'disbursalDate',
        loanFromDate: '2026-01-01',
        loanToDate: '2026-01-31',
        dateFormat: 'yyyy-MM-dd',
      })
    )

    fireEvent.click(screen.getByRole('button', { name: 'Parameters' }))

    expect(screen.queryByText('Micro Business Loan')).toBeNull()
    expect(screen.getByLabelText<HTMLInputElement>('From Date*').value).toBe(
      '2026-01-01'
    )
    expect(screen.getByLabelText<HTMLInputElement>('To Date*').value).toBe(
      '2026-01-31'
    )
    expect(advancedSearch).toHaveBeenCalledTimes(1)
  })

  it('locks the parameters and searches once while a search is running', async () => {
    let finish: (value: unknown) => void = () => {}
    advancedSearch.mockReturnValue(new Promise(resolve => (finish = resolve)))
    await openForm()
    fillDates()
    const form = summaryButton().closest('form')!
    fireEvent.submit(form)
    fireEvent.submit(form)

    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Loading...' })
        .disabled
    ).toBe(true)
    expect(
      screen.getByLabelText('From Date*').closest('fieldset')!.disabled
    ).toBe(true)
    expect(advancedSearch).toHaveBeenCalledTimes(1)

    finish({ data: [] })
    expect(
      await screen.findByText('No loans match these filters.')
    ).toBeTruthy()
  })

  it('keeps the form and shows the error when the search fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    advancedSearch.mockRejectedValue({ response: { data: { status: 500 } } })
    await openForm()
    fillDates()
    fireEvent.click(summaryButton())

    expect(
      await screen.findByText('Failed to run the fund mapping search.')
    ).toBeTruthy()
    expect(summaryButton()).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('sorts the summary by a column, numbers by value', async () => {
    advancedSearch.mockResolvedValue({ data: ROWS })
    await openForm()
    fillDates()
    fireEvent.click(summaryButton())
    fireEvent.click(await screen.findByRole('button', { name: 'Outstanding' }))

    expect(firstCells()).toEqual(['North Branch', 'Head Office'])
    expect(
      screen
        .getByRole('columnheader', { name: 'Outstanding' })
        .getAttribute('aria-sort')
    ).toBe('ascending')

    fireEvent.click(screen.getByRole('button', { name: 'Outstanding' }))
    expect(firstCells()).toEqual(['Head Office', 'North Branch'])
  })

  it('pages through a long summary', async () => {
    advancedSearch.mockResolvedValue({
      data: Array.from({ length: 12 }, (_, i) => ({
        ...ROWS[0],
        officeName: `Office ${i + 1}`,
      })),
    })
    await openForm()
    fillDates()
    fireEvent.click(summaryButton())

    await screen.findByText('Office 1')
    expect(firstCells()).toHaveLength(10)
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(firstCells()).toEqual(['Office 11', 'Office 12'])
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Next' }).disabled
    ).toBe(true)
  })
})
