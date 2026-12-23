/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { ReactNode } from 'react'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { retrieveOfficeTemplate, createReport } = vi.hoisted(() => ({
  retrieveOfficeTemplate: vi.fn(),
  createReport: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ReportsApi: class {
    retrieveOfficeTemplate = retrieveOfficeTemplate
    createReport = createReport
  },
}))

// Radix Select does not open in jsdom, so a native select stands in for it
vi.mock('@/components/ui/select', () => ({
  Select: ({
    value,
    onValueChange,
    disabled,
    children,
  }: {
    value: string
    onValueChange: (value: string) => void
    disabled?: boolean
    children: ReactNode
  }) => (
    <select
      value={value}
      disabled={disabled}
      onChange={e => onValueChange(e.target.value)}
    >
      <option value="">Select</option>
      {children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: ReactNode }) => (
    <option value={value}>{children}</option>
  ),
}))

import CreateReports from '../CreateReports'
import { getTenantId, setTenantId } from '@/lib/http-client'

const CurrentPath = () => <div data-testid="path">{useLocation().pathname}</div>

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/system/reports/create']}>
      <Routes>
        <Route path="/system/reports/create" element={<CreateReports />} />
        <Route path="*" element={<CurrentPath />} />
      </Routes>
    </MemoryRouter>
  )

// Order of the selects on the page: type, sub type, category, then parameters
const selects = () => screen.getAllByRole('combobox')

describe('CreateReports', () => {
  beforeEach(() => {
    retrieveOfficeTemplate.mockResolvedValue({
      data: {
        allowedReportTypes: ['Table', 'Chart', 'Pentaho'],
        allowedReportSubTypes: ['Bar', 'Pie'],
        allowedParameters: [{ id: 5, parameterName: 'OfficeIdSelectOne' }],
      },
    })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('creates a Table report with its SQL and parameter, then opens it', async () => {
    createReport.mockResolvedValue({ data: { resourceId: 12 } })
    renderPage()

    fireEvent.change(await screen.findByLabelText('Report Name *'), {
      target: { value: 'Active Clients' },
    })
    fireEvent.change(selects()[0], { target: { value: 'Table' } })
    fireEvent.change(selects()[2], { target: { value: 'Client' } })
    fireEvent.change(screen.getByLabelText('SQL *'), {
      target: { value: 'select 1' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Add Parameter/ }))
    fireEvent.change(selects()[3], { target: { value: '5' } })
    fireEvent.change(
      screen.getByLabelText('Parameter Name Passed to Report Engine'),
      { target: { value: 'officeId' } }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => expect(createReport).toHaveBeenCalledTimes(1))
    expect(createReport.mock.calls[0][0]).toEqual({
      reportName: 'Active Clients',
      reportType: 'Table',
      reportSubType: undefined,
      reportCategory: 'Client',
      description: undefined,
      reportSql: 'select 1',
      reportParameters: [{ parameterId: 5, reportParameterName: 'officeId' }],
      useReport: false,
    })
    expect((await screen.findByTestId('path')).textContent).toBe(
      '/system/reports/12'
    )
  })

  it('asks for a sub type before creating a Chart report', async () => {
    renderPage()

    fireEvent.change(await screen.findByLabelText('Report Name *'), {
      target: { value: 'Loans by Officer' },
    })
    fireEvent.change(selects()[0], { target: { value: 'Chart' } })
    fireEvent.change(screen.getByLabelText('SQL *'), {
      target: { value: 'select 1' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Report sub type is required for a Chart report.'
    )
    expect(createReport).not.toHaveBeenCalled()
  })

  it('clears the sub type error once a sub type is chosen', async () => {
    renderPage()

    fireEvent.change(await screen.findByLabelText('Report Name *'), {
      target: { value: 'Loans by Officer' },
    })
    fireEvent.change(selects()[0], { target: { value: 'Chart' } })
    fireEvent.change(screen.getByLabelText('SQL *'), {
      target: { value: 'select 1' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await screen.findByRole('alert')

    fireEvent.change(selects()[1], { target: { value: 'Bar' } })

    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('clears the parameter error once the empty parameter row is removed', async () => {
    renderPage()

    fireEvent.change(await screen.findByLabelText('Report Name *'), {
      target: { value: 'Client Statement' },
    })
    fireEvent.change(selects()[0], { target: { value: 'Pentaho' } })
    fireEvent.click(screen.getByRole('button', { name: /Add Parameter/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Select an allowed parameter for each report parameter.'
    )

    fireEvent.click(screen.getByRole('button', { name: 'Remove parameter 1' }))

    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('rejects a report name longer than 100 characters', async () => {
    renderPage()

    fireEvent.change(await screen.findByLabelText('Report Name *'), {
      target: { value: 'a'.repeat(101) },
    })
    fireEvent.change(selects()[0], { target: { value: 'Pentaho' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Report name must be 100 characters or fewer.'
    )
    expect(createReport).not.toHaveBeenCalled()
  })

  it('does not save to a tenant signed in to in another tab', async () => {
    const tenant = getTenantId()
    renderPage()

    fireEvent.change(await screen.findByLabelText('Report Name *'), {
      target: { value: 'Client Statement' },
    })
    fireEvent.change(selects()[0], { target: { value: 'Pentaho' } })
    setTenantId(`${tenant}-other`)
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

      expect((await screen.findByRole('alert')).textContent).toBe(
        'You signed in to another tenant in another tab. Please open this page again.'
      )
      expect(createReport).not.toHaveBeenCalled()
    } finally {
      setTenantId(tenant)
    }
  })

  it('does not open the saved report after a sign in to another tenant during the save', async () => {
    const tenant = getTenantId()
    let finishSave: (value: unknown) => void = () => {}
    createReport.mockReturnValue(
      new Promise(resolve => {
        finishSave = resolve
      })
    )
    renderPage()

    fireEvent.change(await screen.findByLabelText('Report Name *'), {
      target: { value: 'Client Statement' },
    })
    fireEvent.change(selects()[0], { target: { value: 'Pentaho' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() => expect(createReport).toHaveBeenCalledTimes(1))

    setTenantId(`${tenant}-other`)
    try {
      finishSave({ data: { resourceId: 15 } })

      expect((await screen.findByRole('alert')).textContent).toBe(
        'The report was saved, but you signed in to another tenant in another tab. Please open this page again.'
      )
      expect(screen.queryByTestId('path')).toBeNull()
    } finally {
      setTenantId(tenant)
    }
  })

  it('does not ask for or send SQL for a Pentaho report', async () => {
    createReport.mockResolvedValue({ data: { resourceId: 13 } })
    renderPage()

    fireEvent.change(await screen.findByLabelText('Report Name *'), {
      target: { value: 'Client Statement' },
    })
    fireEvent.change(selects()[0], { target: { value: 'Pentaho' } })
    expect(screen.queryByLabelText('SQL *')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => expect(createReport).toHaveBeenCalledTimes(1))
    expect(createReport.mock.calls[0][0].reportSql).toBeUndefined()
  })

  it('keeps a failed template load on screen and loads it again on Retry', async () => {
    retrieveOfficeTemplate.mockRejectedValueOnce(new Error('network down'))
    renderPage()

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Failed to load the report template.'
    )
    // No form to type into, so nothing can clear the message
    expect(screen.queryByLabelText('Report Name *')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByLabelText('Report Name *')).toBeTruthy()
    expect(retrieveOfficeTemplate).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('stays where the user went when a save finishes after leaving the page', async () => {
    let finishSave: (value: unknown) => void = () => {}
    createReport.mockReturnValue(
      new Promise(resolve => {
        finishSave = resolve
      })
    )
    renderPage()

    fireEvent.change(await screen.findByLabelText('Report Name *'), {
      target: { value: 'Client Statement' },
    })
    fireEvent.change(selects()[0], { target: { value: 'Pentaho' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() => expect(createReport).toHaveBeenCalledTimes(1))

    fireEvent.click(screen.getByText('Home'))
    expect((await screen.findByTestId('path')).textContent).toBe('/home')

    finishSave({ data: { resourceId: 14 } })
    await new Promise(resolve => setTimeout(resolve, 0))

    expect(screen.getByTestId('path').textContent).toBe('/home')
  })
})
