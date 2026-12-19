/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import loansLocale from '@/locales/en-US/loans.json'
import commonLocale from '@/locales/en-US/common.json'

const { getMock, postMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
}))

vi.mock('@/lib/axios', () => ({
  default: {
    get: getMock,
    post: postMock,
  },
}))

vi.mock('@/components/custom/select/AppSelect', () => ({
  default: ({
    selectLabel,
    selectPlaceholder,
    selectValue,
    selectOnChange,
    selectOptions,
    disabled,
  }: {
    selectLabel: string
    selectPlaceholder: string
    selectValue: string
    selectOnChange: (val: string) => void
    selectOptions: Array<{ id: string; name: string }>
    disabled?: boolean
  }) => (
    <label>
      <span>{selectLabel}</span>
      <select
        aria-label={selectLabel}
        value={selectValue}
        disabled={disabled}
        onChange={e => selectOnChange(e.target.value)}
      >
        <option value="">{selectPlaceholder}</option>
        {selectOptions.map(opt => (
          <option key={opt.id} value={opt.id}>
            {opt.name}
          </option>
        ))}
      </select>
    </label>
  ),
}))

import LoanScreenReports from '../LoanScreenReports'

const renderAtClientLoan = () =>
  render(
    <MemoryRouter
      initialEntries={[
        '/clients/5/loans-accounts/101/actions/LoanScreenReports',
      ]}
    >
      <Routes>
        <Route
          path="/clients/:clientId/loans-accounts/:loanId/actions/LoanScreenReports"
          element={<LoanScreenReports />}
        />
        <Route
          path="/clients/:clientId/loans-accounts/:loanId/general"
          element={<div data-testid="loan-general-page">Loan General</div>}
        />
      </Routes>
    </MemoryRouter>
  )

describe('LoanScreenReports', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    i18next.addResourceBundle('en', 'loans', loansLocale, true, true)
    i18next.addResourceBundle('en', 'common', commonLocale, true, true)
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('loads loan document templates, generates a sanitized HTML report, and prints it', async () => {
    getMock.mockResolvedValueOnce({
      data: [
        { id: 12, name: 'Loan Agreement Summary' },
        { id: 15, name: 'Repayment Receipt' },
      ],
    })
    postMock.mockResolvedValueOnce({
      data: '<h2>Loan Agreement</h2><p>Borrower: Aarav</p><script>alert(1)</script><img src="x" onerror="alert(2)" />',
    })

    renderAtClientLoan()

    const select = await screen.findByLabelText('Loan Screen Reports')
    await waitFor(() => {
      expect(select).toHaveProperty('disabled', false)
    })

    expect(getMock).toHaveBeenCalledWith('/v1/templates', {
      params: { entityId: 1, typeId: 0 },
    })

    const generateButton = screen.getByRole('button', {
      name: 'Generate Report',
    })
    const printButton = screen.getByRole('button', { name: 'Print' })
    expect(generateButton).toHaveProperty('disabled', true)
    expect(printButton).toHaveProperty('disabled', true)
    expect(screen.getByText('Please select a screen report.')).toBeTruthy()

    fireEvent.change(select, { target: { value: '12' } })
    expect(generateButton).toHaveProperty('disabled', false)

    fireEvent.click(generateButton)

    await waitFor(() => {
      expect(screen.getByTestId('loan-screen-report-output')).toBeTruthy()
    })

    expect(postMock).toHaveBeenCalledWith(
      '/v1/templates/12',
      {},
      {
        params: { loanId: '101' },
        headers: { Accept: 'text/html' },
        responseType: 'text',
      }
    )

    const output = screen.getByTestId('loan-screen-report-output')
    expect(output.textContent).toContain('Loan Agreement')
    expect(output.textContent).toContain('Borrower: Aarav')
    expect(output.innerHTML).not.toContain('<script')
    expect(output.innerHTML).not.toContain('onerror')
    expect(printButton).toHaveProperty('disabled', false)

    const printDoc = document.implementation.createHTMLDocument('')
    const focusMock = vi.fn()
    const printMock = vi.fn()
    const closeMock = vi.fn()
    const openSpy = vi.spyOn(window, 'open').mockReturnValue({
      document: printDoc,
      focus: focusMock,
      print: printMock,
      close: closeMock,
      opener: window,
    } as unknown as Window)

    fireEvent.click(printButton)

    expect(openSpy).toHaveBeenCalledWith('', '_blank', 'height=600,width=800')
    expect(printDoc.body.innerHTML).toContain('Loan Agreement')
    expect(printDoc.body.innerHTML).not.toContain('<script')
    expect(focusMock).toHaveBeenCalledTimes(1)
    expect(printMock).toHaveBeenCalledTimes(1)
  })

  it('shows an alert when the print popup is blocked', async () => {
    getMock.mockResolvedValueOnce({
      data: [{ id: 12, name: 'Loan Agreement Summary' }],
    })
    postMock.mockResolvedValueOnce({
      data: 'Plain text loan summary\nLine 2',
    })

    renderAtClientLoan()

    const select = await screen.findByLabelText('Loan Screen Reports')
    await waitFor(() => {
      expect(select).toHaveProperty('disabled', false)
    })

    fireEvent.change(select, { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate Report' }))

    await waitFor(() => {
      expect(screen.getByTestId('loan-screen-report-output').textContent).toBe(
        'Plain text loan summary\nLine 2'
      )
    })

    vi.spyOn(window, 'open').mockReturnValue(null)
    fireEvent.click(screen.getByRole('button', { name: 'Print' }))

    expect(screen.getByRole('alert').textContent).toContain(
      'Unable to open the print window'
    )
  })

  it('shows Fineract error message when loading templates or generating fails', async () => {
    getMock.mockRejectedValueOnce({
      response: {
        data: { defaultUserMessage: 'Templates service unavailable' },
      },
    })

    renderAtClientLoan()

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(
        'Templates service unavailable'
      )
    })

    expect(screen.getByLabelText('Loan Screen Reports')).toHaveProperty(
      'disabled',
      true
    )
    cleanup()

    getMock.mockResolvedValueOnce({
      data: [{ id: 12, name: 'Loan Agreement Summary' }],
    })
    postMock.mockRejectedValueOnce({
      response: {
        data: JSON.stringify({
          errors: [{ defaultUserMessage: 'Loan template merge failed' }],
        }),
      },
    })

    renderAtClientLoan()

    const select = await screen.findByLabelText('Loan Screen Reports')
    await waitFor(() => {
      expect(select).toHaveProperty('disabled', false)
    })
    fireEvent.change(select, { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate Report' }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(
        'Loan template merge failed'
      )
    })
  })

  it('navigates back to the loan general view on Cancel', async () => {
    getMock.mockResolvedValueOnce({ data: [] })

    renderAtClientLoan()

    await waitFor(() => {
      expect(screen.getByLabelText('Loan Screen Reports')).toHaveProperty(
        'disabled',
        true
      )
    })

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    await waitFor(() => {
      expect(screen.getByTestId('loan-general-page')).toBeTruthy()
    })
  })

  it('clears previous output when template changes or regeneration fails', async () => {
    getMock.mockResolvedValueOnce({
      data: [
        { id: 12, name: 'Loan Agreement Summary' },
        { id: 15, name: 'Repayment Receipt' },
      ],
    })
    postMock
      .mockResolvedValueOnce({ data: '<p>Agreement content</p>' })
      .mockResolvedValueOnce({ data: '<p>Receipt content</p>' })
      .mockRejectedValueOnce({
        response: {
          data: JSON.stringify({ defaultUserMessage: 'Generation failed' }),
        },
      })

    renderAtClientLoan()

    const select = await screen.findByLabelText('Loan Screen Reports')
    await waitFor(() => {
      expect(select).toHaveProperty('disabled', false)
    })

    fireEvent.change(select, { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate Report' }))

    await waitFor(() => {
      expect(screen.getByTestId('loan-screen-report-output').textContent).toBe(
        'Agreement content'
      )
    })
    expect(screen.getByRole('button', { name: 'Print' })).toHaveProperty(
      'disabled',
      false
    )

    // Changing the selected template clears the previous output
    fireEvent.change(select, { target: { value: '15' } })
    expect(screen.queryByTestId('loan-screen-report-output')).toBeNull()
    expect(screen.getByRole('button', { name: 'Print' })).toHaveProperty(
      'disabled',
      true
    )

    // Generating template 15 succeeds, then a failed regeneration clears it
    fireEvent.click(screen.getByRole('button', { name: 'Generate Report' }))
    await waitFor(() => {
      expect(screen.getByTestId('loan-screen-report-output').textContent).toBe(
        'Receipt content'
      )
    })

    fireEvent.click(screen.getByRole('button', { name: 'Generate Report' }))
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe('Generation failed')
    })
    expect(screen.queryByTestId('loan-screen-report-output')).toBeNull()
    expect(screen.getByRole('button', { name: 'Print' })).toHaveProperty(
      'disabled',
      true
    )
  })

  it('invalidates in-flight report generation and clears output when loanId changes', async () => {
    let resolveFirstReport!: (value: { data: string }) => void
    getMock
      .mockResolvedValueOnce({
        data: [{ id: 12, name: 'Loan Agreement Summary' }],
      })
      .mockResolvedValueOnce({
        data: [{ id: 12, name: 'Loan Agreement Summary' }],
      })
    postMock.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveFirstReport = resolve
        })
    )

    const SwitchLoanButton = () => {
      const navigate = useNavigate()
      return (
        <button
          type="button"
          onClick={() =>
            navigate('/clients/5/loans-accounts/102/actions/LoanScreenReports')
          }
        >
          Switch Loan
        </button>
      )
    }

    render(
      <MemoryRouter
        initialEntries={[
          '/clients/5/loans-accounts/101/actions/LoanScreenReports',
        ]}
      >
        <SwitchLoanButton />
        <Routes>
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/LoanScreenReports"
            element={<LoanScreenReports />}
          />
        </Routes>
      </MemoryRouter>
    )

    const select = await screen.findByLabelText('Loan Screen Reports')
    await waitFor(() => {
      expect(select).toHaveProperty('disabled', false)
    })

    fireEvent.change(select, { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate Report' }))

    fireEvent.click(screen.getByRole('button', { name: 'Switch Loan' }))

    await waitFor(() => {
      expect(getMock).toHaveBeenCalledTimes(2)
    })

    await act(async () => {
      resolveFirstReport({ data: '<p>Stale loan 101 report</p>' })
      await Promise.resolve()
    })

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Generate Report' })
      ).toHaveProperty('disabled', true)
    })

    expect(screen.queryByTestId('loan-screen-report-output')).toBeNull()
    expect(screen.getByRole('button', { name: 'Print' })).toHaveProperty(
      'disabled',
      true
    )
  })

  it('preserves whitespace and literal angle-bracket text for plain-text reports without template text', async () => {
    getMock.mockResolvedValueOnce({
      data: [{ id: 12, name: 'Plain Status Summary' }],
    })
    postMock.mockResolvedValueOnce({
      data: 'Status: <pending>\nBalance: 10',
    })

    renderAtClientLoan()

    const select = await screen.findByLabelText('Loan Screen Reports')
    await waitFor(() => {
      expect(select).toHaveProperty('disabled', false)
    })

    fireEvent.change(select, { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate Report' }))

    await waitFor(() => {
      expect(screen.getByTestId('loan-screen-report-output')).toBeTruthy()
    })

    const output = screen.getByTestId('loan-screen-report-output')
    expect(output.className).toContain('whitespace-pre-wrap')
    expect(output.textContent).toBe('Status: <pending>\nBalance: 10')

    const printDoc = document.implementation.createHTMLDocument('')
    vi.spyOn(window, 'open').mockReturnValue({
      document: printDoc,
      focus: vi.fn(),
      print: vi.fn(),
      close: vi.fn(),
      opener: window,
    } as unknown as Window)

    fireEvent.click(screen.getByRole('button', { name: 'Print' }))

    expect(printDoc.body.innerHTML).toContain('Status: &lt;pending&gt;<br>')
    expect(printDoc.body.innerHTML).toContain('Balance: 10')
  })

  it('keeps plain-text rendering when the template source is plain text even if merged output contains HTML tags', async () => {
    getMock.mockResolvedValueOnce({
      data: [
        {
          id: 12,
          name: 'Plain Template',
          text: 'Status: {{status}}\nNotes: {{notes}}',
        },
      ],
    })
    postMock.mockResolvedValueOnce({
      data: 'Status: Active\nNotes: <p>raw</p>',
    })

    renderAtClientLoan()

    const select = await screen.findByLabelText('Loan Screen Reports')
    await waitFor(() => {
      expect(select).toHaveProperty('disabled', false)
    })

    fireEvent.change(select, { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate Report' }))

    await waitFor(() => {
      expect(screen.getByTestId('loan-screen-report-output')).toBeTruthy()
    })

    const output = screen.getByTestId('loan-screen-report-output')
    expect(output.className).toContain('whitespace-pre-wrap')
    expect(output.textContent).toBe('Status: Active\nNotes: <p>raw</p>')
  })
})
