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
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import common from '@/locales/en-US/common.json'
import organization from '@/locales/en-US/organization.json'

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
    disabled,
  }: {
    selectLabel: string
    selectValue: string
    selectOnChange: (val: string) => void
    selectOptions: { id: number | string; name: string }[]
    disabled?: boolean
  }) => (
    <select
      aria-label={selectLabel}
      value={selectValue}
      disabled={disabled}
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
  beforeAll(() => {
    i18next.addResourceBundle('en-US', 'common', common)
    i18next.addResourceBundle('en-US', 'organization', organization)
  })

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

  it('excludes the selected from loan officer from to loan officer options and resets matching selection', async () => {
    retrieveOffices.mockResolvedValue({
      data: [{ id: 1, name: 'Head Office' }],
    })
    retrieveAll16.mockResolvedValue({
      data: [
        { id: 10, displayName: 'Officer A' },
        { id: 20, displayName: 'Officer B' },
      ],
    })
    loanReassignmentTemplate.mockResolvedValue(templateFor(101, '000101'))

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

    const toSelect = screen.getByLabelText(
      'To loan officer*'
    ) as HTMLSelectElement
    fireEvent.change(toSelect, { target: { value: '10' } })
    expect(toSelect.value).toBe('10')

    fireEvent.change(screen.getByLabelText('From loan officer*'), {
      target: { value: '10' },
    })

    expect(toSelect.value).toBe('')
    expect(
      within(toSelect).queryByRole('option', { name: 'Officer A' })
    ).toBeNull()
    expect(
      within(toSelect).getByRole('option', { name: 'Officer B' })
    ).toBeTruthy()
  })

  it('requires fromLoanOfficerId and at least one selected loan before enabling Submit', async () => {
    retrieveOffices.mockResolvedValue({
      data: [{ id: 1, name: 'Head Office' }],
    })
    retrieveAll16.mockResolvedValue({
      data: [
        { id: 10, displayName: 'Officer A' },
        { id: 20, displayName: 'Officer B' },
      ],
    })
    loanReassignmentTemplate.mockResolvedValue(templateFor(101, '000101'))

    const { container } = render(
      <MemoryRouter>
        <BulkLoanReassignment />
      </MemoryRouter>
    )

    const submitButton = screen.getByRole('button', {
      name: 'Submit',
    }) as HTMLButtonElement
    expect(submitButton.disabled).toBe(true)

    await screen.findByRole('option', { name: 'Head Office' })
    fireEvent.change(screen.getByLabelText('Office*'), {
      target: { value: '1' },
    })
    await screen.findAllByRole('option', { name: 'Officer A' })
    fireEvent.change(container.querySelector('input[type="date"]')!, {
      target: { value: '2026-12-05' },
    })
    fireEvent.change(screen.getByLabelText('To loan officer*'), {
      target: { value: '20' },
    })
    // Still disabled without fromLoanOfficerId or selected loans
    expect(submitButton.disabled).toBe(true)

    fireEvent.change(screen.getByLabelText('From loan officer*'), {
      target: { value: '10' },
    })
    await screen.findByText(/000101/)
    await waitFor(() =>
      expect(screen.getByRole('checkbox').hasAttribute('disabled')).toBe(false)
    )
    // Still disabled before any loan is checked
    expect(submitButton.disabled).toBe(true)

    fireEvent.click(screen.getByRole('checkbox'))
    expect(submitButton.disabled).toBe(false)
  })

  it('shows empty-state messages when clients and groups have no loans to reassign', async () => {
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
          groups: [],
        },
      },
    })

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

    expect(
      await screen.findByText('No client loans available to reassign.')
    ).toBeTruthy()
    expect(
      screen.getByText('No group loans available to reassign.')
    ).toBeTruthy()
  })

  it('shows an inline error alert when template fetch fails', async () => {
    retrieveOffices.mockResolvedValue({
      data: [{ id: 1, name: 'Head Office' }],
    })
    retrieveAll16.mockResolvedValue({
      data: [{ id: 10, displayName: 'Officer A' }],
    })
    loanReassignmentTemplate.mockRejectedValue(new Error('network error'))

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

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Failed to load reassignment template.'
    )
  })

  it('shows an inline error alert when loan reassignment fails', async () => {
    retrieveOffices.mockResolvedValue({
      data: [{ id: 1, name: 'Head Office' }],
    })
    retrieveAll16.mockResolvedValue({
      data: [
        { id: 10, displayName: 'Officer A' },
        { id: 20, displayName: 'Officer B' },
      ],
    })
    loanReassignmentTemplate.mockResolvedValue(templateFor(101, '000101'))
    loanReassignment.mockRejectedValue({
      response: {
        data: {
          errors: [
            { defaultUserMessage: 'Assignment date cannot be in the future.' },
          ],
        },
      },
    })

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

    await screen.findByText(/000101/)
    await waitFor(() =>
      expect(screen.getByRole('checkbox').hasAttribute('disabled')).toBe(false)
    )
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Assignment date cannot be in the future.'
    )
  })

  it('clears stale officer options and template errors when switching offices', async () => {
    retrieveOffices.mockResolvedValue({
      data: [
        { id: 1, name: 'Head Office' },
        { id: 2, name: 'Branch Office' },
      ],
    })
    let resolveBranchStaff: (value: unknown) => void = () => {}
    retrieveAll16
      .mockResolvedValueOnce({
        data: [
          { id: 10, displayName: 'Officer A' },
          { id: 20, displayName: 'Officer B' },
        ],
      })
      .mockReturnValueOnce(
        new Promise(resolve => (resolveBranchStaff = resolve))
      )
    loanReassignmentTemplate.mockRejectedValue(new Error('network error'))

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
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Failed to load reassignment template.'
    )

    fireEvent.change(screen.getByLabelText('Office*'), {
      target: { value: '2' },
    })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(
      (screen.getByLabelText('From loan officer*') as HTMLSelectElement)
        .disabled
    ).toBe(true)
    expect(screen.queryByRole('option', { name: 'Officer A' })).toBeNull()

    await act(async () => resolveBranchStaff({ data: [] }))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(
      (screen.getByLabelText('From loan officer*') as HTMLSelectElement)
        .disabled
    ).toBe(false)
  })

  it('disables form controls while reassignment submission is pending', async () => {
    retrieveOffices.mockResolvedValue({
      data: [{ id: 1, name: 'Head Office' }],
    })
    retrieveAll16.mockResolvedValue({
      data: [
        { id: 10, displayName: 'Officer A' },
        { id: 20, displayName: 'Officer B' },
      ],
    })
    loanReassignmentTemplate.mockResolvedValue(templateFor(101, '000101'))
    let rejectSubmit: (err: unknown) => void = () => {}
    loanReassignment.mockReturnValue(
      new Promise((_, reject) => (rejectSubmit = reject))
    )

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
    const dateInput = container.querySelector(
      'input[type="date"]'
    ) as HTMLInputElement
    fireEvent.change(dateInput, { target: { value: '2026-12-05' } })

    await screen.findByText(/000101/)
    await waitFor(() =>
      expect(screen.getByRole('checkbox').hasAttribute('disabled')).toBe(false)
    )
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(
      (screen.getByLabelText('Office*') as HTMLSelectElement).disabled
    ).toBe(true)
    expect(dateInput.disabled).toBe(true)
    expect(
      (screen.getByLabelText('From loan officer*') as HTMLSelectElement)
        .disabled
    ).toBe(true)
    expect(
      (screen.getByLabelText('To loan officer*') as HTMLSelectElement).disabled
    ).toBe(true)
    expect(screen.getByRole('checkbox').hasAttribute('disabled')).toBe(true)

    await act(async () => rejectSubmit(new Error('submit failed')))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Failed to reassign loans.'
    )
    expect(dateInput.disabled).toBe(false)
  })
})
