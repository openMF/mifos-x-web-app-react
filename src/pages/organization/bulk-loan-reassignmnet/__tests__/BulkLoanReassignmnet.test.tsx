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
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const {
  retrieveOffices,
  retrieveAll16,
  loanReassignmentTemplate,
  loanReassignment,
} = vi.hoisted(() => ({
  retrieveOffices: vi.fn(),
  retrieveAll16: vi.fn(),
  loanReassignmentTemplate: vi.fn(),
  loanReassignment: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  OfficesApi: class {
    retrieveOffices = retrieveOffices
  },
  StaffApi: class {
    retrieveAll16 = retrieveAll16
  },
  BulkLoansApi: class {
    loanReassignmentTemplate = loanReassignmentTemplate
    loanReassignment = loanReassignment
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

import BulkLoanReassignment from '../BulkLoanReassignmnet'

const templateFor = (loanId: number, accountNo: string) => ({
  data: {
    accountSummaryCollection: {
      clients: [
        {
          id: loanId,
          displayName: `Client ${loanId}`,
          loans: [{ id: loanId, productName: 'Loan', accountNo }],
        },
      ],
      groups: [],
    },
  },
})

describe('BulkLoanReassignment', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it("keeps the previous officer's loans shown but not selectable while the new list loads", async () => {
    retrieveOffices.mockResolvedValue({
      data: [{ id: 1, name: 'Head Office' }],
    })
    retrieveAll16.mockResolvedValue({
      data: [
        { id: 10, displayName: 'Officer A' },
        { id: 20, displayName: 'Officer B' },
      ],
    })
    let resolveSecond: (value: unknown) => void = () => {}
    loanReassignmentTemplate
      .mockResolvedValueOnce(templateFor(101, '000101'))
      .mockReturnValueOnce(new Promise(resolve => (resolveSecond = resolve)))

    render(
      <MemoryRouter>
        <BulkLoanReassignment />
      </MemoryRouter>
    )

    await screen.findByRole('option', { name: 'Head Office' })
    fireEvent.change(screen.getByLabelText('Office*'), {
      target: { value: '1' },
    })
    await screen.findAllByRole('option', { name: 'Officer A' })
    fireEvent.change(screen.getByLabelText('From loan officer*'), {
      target: { value: '10' },
    })

    const firstLoan = await screen.findByRole('checkbox')
    expect(firstLoan.hasAttribute('disabled')).toBe(false)

    fireEvent.change(screen.getByLabelText('From loan officer*'), {
      target: { value: '20' },
    })
    // The template is not cleared, but its loans belong to Officer A and cannot be ticked
    expect(screen.getByText(/000101/)).toBeTruthy()
    expect(screen.getByRole('checkbox').hasAttribute('disabled')).toBe(true)

    await act(async () => resolveSecond(templateFor(202, '000202')))
    await waitFor(() => expect(screen.getByText(/000202/)).toBeTruthy())
    expect(screen.getByRole('checkbox').hasAttribute('disabled')).toBe(false)
  })
  it('sends a ticked group loan in the loans array', async () => {
    retrieveOffices.mockResolvedValue({
      data: [{ id: 1, name: 'Head Office' }],
    })
    retrieveAll16.mockResolvedValue({
      data: [
        { id: 10, displayName: 'Officer A' },
        { id: 20, displayName: 'Officer B' },
      ],
    })
    loanReassignmentTemplate.mockResolvedValue({
      data: {
        accountSummaryCollection: {
          clients: [],
          groups: [
            {
              id: 7,
              displayName: 'Group 7',
              loans: [
                { id: 303, productName: 'Group Loan', accountNo: '000303' },
              ],
            },
          ],
        },
      },
    })
    loanReassignment.mockResolvedValue({ data: {} })

    const { container } = render(
      <MemoryRouter>
        <BulkLoanReassignment />
      </MemoryRouter>
    )

    await screen.findByRole('option', { name: 'Head Office' })
    fireEvent.change(screen.getByLabelText('Office*'), {
      target: { value: '1' },
    })
    await screen.findAllByRole('option', { name: 'Officer A' })
    fireEvent.change(screen.getByLabelText('From loan officer*'), {
      target: { value: '10' },
    })
    fireEvent.change(screen.getByLabelText('To loan officer*'), {
      target: { value: '20' },
    })
    fireEvent.change(container.querySelector('input[type="date"]')!, {
      target: { value: '2026-12-05' },
    })

    await screen.findByText(/000303/)
    await waitFor(() =>
      expect(screen.getByRole('checkbox').hasAttribute('disabled')).toBe(false)
    )
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => expect(loanReassignment).toHaveBeenCalledTimes(1))
    expect(JSON.parse(loanReassignment.mock.calls[0][0]).loans).toEqual([303])
  })
})
