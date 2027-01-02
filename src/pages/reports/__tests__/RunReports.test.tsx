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
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Query = Record<string, string>

const api = vi.hoisted(() => ({
  reports: vi.fn(),
  run: vi.fn(),
  download: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ReportsApi: class {
    retrieveReportList = api.reports
  },
  RunReportsApi: class {
    runReport = (name: string, _self: unknown, { params }: { params: Query }) =>
      api.run(name, params)
  },
}))

vi.mock('@/pages/loans/loans-list/export-csv', async original => ({
  ...(await original<object>()),
  downloadCsv: api.download,
}))

import RunReports from '../RunReports'

const rows = (...data: unknown[][]) => ({ data: data.map(row => ({ row })) })

const OFFICE = [
  'OfficeIdSelectOne',
  'officeId',
  'Office',
  'select',
  'number',
  '0',
  'Y',
  null,
  null,
]
const OFFICER = [
  'loanOfficerIdSelectAll',
  'loanOfficerId',
  'Loan Officer',
  'select',
  'number',
  '0',
  null,
  'Y',
  'OfficeIdSelectOne',
]
const START = ['startDateSelect', 'startDate', 'startdate', 'date']
const END = ['endDateSelect', 'endDate', 'enddate', 'date']

const CLIENTS = {
  columnHeaders: [
    { columnName: 'Name', columnDisplayType: 'STRING' },
    { columnName: 'Balance', columnDisplayType: 'DECIMAL' },
  ],
  ...rows(
    ...Array.from({ length: 12 }, (_, i) => [`Client ${i + 1}`, i + 0.5])
  ),
}

/** What Fineract answers for each report name; a function may use the query */
let answers: Record<string, unknown>

const open = async (report = 'Client Listing') => {
  render(
    <MemoryRouter
      initialEntries={[`/reports/run/${encodeURIComponent(report)}`]}
    >
      <Routes>
        <Route path="/reports/run/:reportName" element={<RunReports />} />
      </Routes>
    </MemoryRouter>
  )
  await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
}

const choose = async (field: RegExp, option: string) => {
  const select = screen.getByRole('combobox', { name: field })
  await waitFor(() => expect(select).toHaveProperty('disabled', false))
  fireEvent.keyDown(select, { key: 'ArrowDown' })
  fireEvent.click(await screen.findByRole('option', { name: option }))
}

const runButton = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: 'Run Report' })

/** The queries sent for one report */
const sent = (name: string) =>
  api.run.mock.calls.filter(call => call[0] === name).map(call => call[1])

describe('RunReports', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    answers = {
      FullParameterList: rows(OFFICE),
      OfficeIdSelectOne: rows([1, 'Head Office'], [2, '....Pune']),
      'Client Listing': CLIENTS,
    }
    api.reports.mockResolvedValue({
      data: [
        {
          id: 1,
          reportName: 'Client Listing',
          reportCategory: 'Client',
          reportType: 'Table',
        },
        { id: 2, reportName: 'Loan Chart', reportType: 'Chart' },
        { id: 3, reportName: 'Balance Sheet', reportType: 'Pentaho' },
      ],
    })
    api.run.mockImplementation(async (name: string, query: Query) => {
      const answer = answers[name]
      const data = typeof answer === 'function' ? answer(query) : answer
      if (data instanceof Error) throw data
      return { data: await data }
    })
  })

  afterEach(cleanup)

  it('keeps Run Report disabled until the office is chosen, then sends R_officeId', async () => {
    await open()
    expect(sent('FullParameterList')).toEqual([
      { R_reportListing: 'Client Listing', parameterType: true },
    ])
    expect(runButton().disabled).toBe(true)

    await choose(/Office/, 'Pune')
    expect(runButton().disabled).toBe(false)
    fireEvent.click(runButton())

    expect(await screen.findByRole('table')).toBeTruthy()
    expect(sent('Client Listing')).toEqual([{ R_officeId: '2' }])
  })

  it('shows the rows in pages, with the chosen number of decimals', async () => {
    await open()
    await choose(/Office/, 'Head Office')
    fireEvent.click(runButton())
    const table = await screen.findByRole('table')

    expect(within(table).getAllByRole('row')).toHaveLength(11)
    expect(screen.getByText('1–10 of 12')).toBeTruthy()
    expect(within(table).getByText('0.50')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(within(table).getByText('Client 12')).toBeTruthy()
    expect(screen.getByText('11–12 of 12')).toBeTruthy()

    await choose(/Decimal places/, '3')
    expect(within(table).getByText('11.500')).toBeTruthy()

    await choose(/Rows per page/, '25')
    expect(screen.getByText('1–12 of 12')).toBeTruthy()
  })

  it('exports every row, not only the page shown', async () => {
    await open()
    await choose(/Office/, 'Head Office')
    fireEvent.click(runButton())
    fireEvent.click(await screen.findByRole('button', { name: 'Export CSV' }))

    const [fileName, csv] = api.download.mock.calls[0]
    expect(fileName).toMatch(/^Client Listing_\d{4}-\d\d-\d\d_\d{4}\.csv$/)
    expect(csv.split('\r\n')).toHaveLength(13)
    expect(csv).toContain('Client 12,11.5')
  })

  it('says so when the report has no data', async () => {
    answers['Client Listing'] = { columnHeaders: [], data: [] }
    await open()
    await choose(/Office/, 'Head Office')
    fireEvent.click(runButton())

    expect(await screen.findByText(/This report has no data/)).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Export CSV' })).toBeNull()
  })

  it("shows Fineract's reason when the report fails, and can run again", async () => {
    answers['Client Listing'] = Object.assign(new Error('refused'), {
      isAxiosError: true,
      response: {
        status: 400,
        data: { errors: [{ defaultUserMessage: 'officeId is required.' }] },
      },
    })
    await open()
    await choose(/Office/, 'Head Office')
    fireEvent.click(runButton())
    expect((await screen.findByRole('alert')).textContent).toBe(
      'officeId is required.'
    )

    answers['Client Listing'] = CLIENTS
    fireEvent.click(runButton())
    expect(await screen.findByRole('table')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('removes old results when a field changes', async () => {
    await open()
    await choose(/Office/, 'Head Office')
    fireEvent.click(runButton())
    await screen.findByRole('table')

    await choose(/Office/, 'Pune')
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('ignores the answer of a run that is no longer wanted', async () => {
    let answerLate = (_: unknown) => {}
    answers['Client Listing'] = new Promise(resolve => (answerLate = resolve))
    await open()
    await choose(/Office/, 'Head Office')
    fireEvent.click(runButton())
    await choose(/Office/, 'Pune')

    answerLate(CLIENTS)
    await new Promise(resolve => setTimeout(resolve))
    expect(screen.queryByRole('table')).toBeNull()
    expect(runButton().disabled).toBe(false)
  })

  it('loads loan officers for the chosen office, and clears them on a new one', async () => {
    answers.FullParameterList = rows(OFFICE, OFFICER)
    answers.loanOfficerIdSelectAll = (query: Query) =>
      query.R_officeId === '1' ? rows([5, 'Asha']) : rows([6, 'Ravi'])
    await open()
    expect(screen.queryByRole('combobox', { name: /Loan Officer/ })).toBeNull()

    await choose(/Office/, 'Head Office')
    await choose(/Loan Officer/, 'Asha')
    expect(runButton().disabled).toBe(false)

    await choose(/^Office/, 'Pune')
    expect(runButton().disabled).toBe(true)
    await choose(/Loan Officer/, 'All')
    fireEvent.click(runButton())

    await waitFor(() =>
      expect(sent('Client Listing')).toEqual([
        { R_officeId: '2', R_loanOfficerId: '-1' },
      ])
    )
    expect(sent('loanOfficerIdSelectAll')).toEqual([
      { R_officeId: '1', parameterType: true },
      { R_officeId: '2', parameterType: true },
    ])
  })

  it('offers to load the choices again when they fail', async () => {
    answers.OfficeIdSelectOne = new Error('offline')
    await open()
    expect((await screen.findByRole('alert')).textContent).toContain(
      'The choices for Office could not be loaded.'
    )

    answers.OfficeIdSelectOne = rows([1, 'Head Office'])
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    await choose(/Office/, 'Head Office')
    expect(runButton().disabled).toBe(false)
  })

  it('does not run with an end date before the start date', async () => {
    answers.FullParameterList = rows(START, END)
    await open()
    fireEvent.change(screen.getByLabelText(/Start Date/), {
      target: { value: '2026-12-10' },
    })
    fireEvent.change(screen.getByLabelText(/End Date/), {
      target: { value: '2026-12-01' },
    })
    expect(screen.getByRole('alert').textContent).toBe(
      'The end date cannot be before the start date.'
    )
    expect(runButton().disabled).toBe(true)

    fireEvent.change(screen.getByLabelText(/End Date/), {
      target: { value: '2026-12-31' },
    })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(runButton().disabled).toBe(false)
  })

  it('draws a chart report and keeps its table', async () => {
    answers['Loan Chart'] = {
      columnHeaders: [
        { columnName: 'Product', columnDisplayType: 'STRING' },
        { columnName: 'Loans', columnDisplayType: 'INTEGER' },
      ],
      ...rows(['Farm', 3], ['Home', 5]),
    }
    answers.FullParameterList = rows()
    await open('Loan Chart')
    fireEvent.click(runButton())

    expect(
      await screen.findByRole('img', { name: 'Chart of Loan Chart' })
    ).toBeTruthy()
    expect(screen.getByRole('table')).toBeTruthy()
  })

  it('says a Pentaho report cannot be shown yet', async () => {
    answers.FullParameterList = rows()
    await open('Balance Sheet')
    expect(screen.getByRole('alert').textContent).toBe(
      'Pentaho reports cannot be shown here yet.'
    )
    expect(runButton().disabled).toBe(true)
  })

  it('tells an unknown report from a failed request', async () => {
    await open('Nothing')
    expect(screen.getByRole('alert').textContent).toBe(
      'No report named "Nothing" was found.'
    )
    cleanup()

    api.reports.mockRejectedValue(new Error('offline'))
    await open()
    expect(screen.getByRole('alert').textContent).toBe(
      'This report could not be loaded. Please try again.'
    )
  })
})
