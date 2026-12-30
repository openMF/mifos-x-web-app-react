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
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  get: vi.fn(),
  createLoanRescheduleRequest: vi.fn(),
}))

vi.mock('@/lib/axios', () => ({ default: { get: api.get } }))
vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  RescheduleLoansApi: class {
    createLoanRescheduleRequest = api.createLoanRescheduleRequest
  },
}))
vi.mock('@/lib/business-date', async () => {
  const { useState } = await import('react')
  return { useBusinessDateState: () => useState('2026-12-15') }
})

import LoanReschedule from '../LoanReschedule'

const Location = () => (
  <output data-testid="location">{useLocation().pathname}</output>
)

const renderPage = (failing?: string) => {
  api.get.mockImplementation((url: string) => {
    if (failing && url.endsWith(failing))
      return Promise.reject(new Error('Network Error'))
    return Promise.resolve({
      data: url.endsWith('rescheduleloans/template')
        ? {
            rescheduleReasons: [{ id: 23, name: 'Client asked for more time' }],
          }
        : {
            repaymentSchedule: {
              periods: [
                { dueDate: [2026, 10, 26] }, // the disbursement row, no period
                { period: 1, dueDate: [2026, 11, 26], complete: true },
                { period: 2, dueDate: [2026, 12, 26], complete: false },
                { period: 3, dueDate: [2027, 1, 26], complete: false },
              ],
            },
          },
    })
  })
  render(
    <MemoryRouter
      initialEntries={['/groups/1/loans-accounts/8/actions/Reschedule']}
    >
      <Routes>
        <Route
          path="/groups/:groupId/loans-accounts/:loanId/actions/Reschedule"
          element={<LoanReschedule />}
        />
        <Route path="*" element={<Location />} />
      </Routes>
    </MemoryRouter>
  )
}

/** Opens a Radix select by its label and picks an option */
const pick = async (label: RegExp, option: RegExp) => {
  fireEvent.keyDown(screen.getByRole('combobox', { name: label }), {
    key: 'Enter',
  })
  fireEvent.click(await screen.findByRole('option', { name: option }))
}

const fillBase = async () => {
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2))
  await pick(/Reschedule from Installment On/, /installment 2/)
  await pick(/Reason for Rescheduling/, /Client asked for more time/)
}

const submit = () => screen.getByRole('button', { name: 'Submit' })

describe('LoanReschedule', () => {
  beforeEach(() => {
    api.createLoanRescheduleRequest.mockResolvedValue({ data: {} })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it("offers the loan's unpaid installments and the reschedule reasons", async () => {
    renderPage()
    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith('v1/loans/8', {
        params: { associations: 'repaymentSchedule' },
      })
    )

    fireEvent.keyDown(
      screen.getByRole('combobox', { name: /Reschedule from Installment On/ }),
      { key: 'Enter' }
    )
    const installments = (await screen.findAllByRole('option')).map(
      o => o.textContent
    )
    expect(installments).toHaveLength(2)
    expect(installments.join()).toMatch(/installment 2.*installment 3/)
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })

    fireEvent.keyDown(
      screen.getByRole('combobox', { name: /Reason for Rescheduling/ }),
      { key: 'Enter' }
    )
    expect(
      await screen.findByRole('option', { name: 'Client asked for more time' })
    ).toBeTruthy()
  })

  it('sends the request with only the changes that are ticked', async () => {
    renderPage()
    await fillBase()
    fireEvent.change(screen.getByLabelText('Comments'), {
      target: { value: 'Harvest came late' },
    })
    fireEvent.click(screen.getByText('Extend Repayment Period'))
    fireEvent.change(screen.getByLabelText(/Number Of new Repayments/), {
      target: { value: '2' },
    })

    fireEvent.click(submit())

    await waitFor(() =>
      expect(api.createLoanRescheduleRequest).toHaveBeenCalledWith({
        loanId: 8,
        rescheduleFromDate: '26 December 2026',
        rescheduleReasonId: 23,
        submittedOnDate: '15 December 2026',
        rescheduleReasonComment: 'Harvest came late',
        extraTerms: 2,
        dateFormat: 'dd MMMM yyyy',
        locale: 'en',
      })
    )
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/groups/1/loans-accounts/8/general'
      )
    )
  })

  it('keeps Submit off until a ticked change has a usable value', async () => {
    renderPage()
    await fillBase()
    expect(submit().hasAttribute('disabled')).toBe(false)

    fireEvent.click(screen.getByText('Introduce Mid-term grace periods'))
    expect(submit().hasAttribute('disabled')).toBe(true)
    fireEvent.change(screen.getByLabelText('Principal Grace Periods'), {
      target: { value: '1.5' },
    })
    expect(submit().hasAttribute('disabled')).toBe(true)
    fireEvent.change(screen.getByLabelText('Principal Grace Periods'), {
      target: { value: '1' },
    })
    expect(submit().hasAttribute('disabled')).toBe(false)

    fireEvent.click(screen.getByText('Change Repayment Date'))
    expect(submit().hasAttribute('disabled')).toBe(true)
    fireEvent.change(screen.getByLabelText(/Installment Rescheduled to/), {
      target: { value: '2027-01-05' },
    })
    fireEvent.click(submit())

    await waitFor(() =>
      expect(api.createLoanRescheduleRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          graceOnPrincipal: 1,
          adjustedDueDate: '05 January 2027',
        })
      )
    )
    expect(api.createLoanRescheduleRequest.mock.calls[0][0]).not.toHaveProperty(
      'graceOnInterest'
    )
  })

  it.each([
    [
      'rescheduleloans/template',
      'Could not load the reschedule reasons.',
      /Reschedule from Installment On/,
      /installment 2/,
    ],
    [
      'loans/8',
      'Could not load the repayment schedule.',
      /Reason for Rescheduling/,
      /Client asked for more time/,
    ],
  ])(
    'says so when %s does not load',
    async (failing, message, otherSelect, otherOption) => {
      renderPage(failing)

      expect(await screen.findByText(message)).toBeTruthy()
      // the other list still loads
      fireEvent.keyDown(screen.getByRole('combobox', { name: otherSelect }), {
        key: 'Enter',
      })
      expect(
        await screen.findByRole('option', { name: otherOption })
      ).toBeTruthy()
    }
  )

  it('shows the reason Fineract gives when it refuses', async () => {
    api.createLoanRescheduleRequest.mockRejectedValue({
      response: {
        data: {
          errors: [
            {
              defaultUserMessage:
                'Loan rescheduling is not supported for this loan',
            },
          ],
        },
      },
    })
    renderPage()
    await fillBase()

    fireEvent.click(submit())

    expect(
      await screen.findByText(
        'Loan rescheduling is not supported for this loan'
      )
    ).toBeTruthy()
    expect(screen.queryByTestId('location')).toBeNull()
  })
})
