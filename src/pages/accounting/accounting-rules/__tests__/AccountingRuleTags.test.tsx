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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { templateMock, createMock, retrieveMock, updateMock } = vi.hoisted(
  () => ({
    templateMock: vi.fn(),
    createMock: vi.fn(),
    retrieveMock: vi.fn(),
    updateMock: vi.fn(),
  })
)

vi.mock('@/fineract-api', () => ({
  AccountingRulesApi: class {
    retrieveTemplate1 = templateMock
    createAccountingRule = createMock
    retreiveAccountingRule = retrieveMock
    updateAccountingRule = updateMock
  },
}))
vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))

// The Radix select does not open in jsdom, so a native select stands in for it.
vi.mock('@/components/custom/select/AppSelect', () => ({
  default: ({
    selectLabel,
    selectValue,
    selectOnChange,
    selectOptions,
  }: {
    selectLabel: string
    selectValue: string
    selectOnChange: (value: string) => void
    selectOptions: { id: number | string; name: string }[]
  }) => (
    <select
      aria-label={selectLabel}
      value={selectValue}
      onChange={e => selectOnChange(e.target.value)}
    >
      <option value="" />
      {selectOptions.map(option => (
        <option key={option.id} value={option.id.toString()}>
          {option.name}
        </option>
      ))}
    </select>
  ),
}))

import CreateAccountingRule from '../CreateAccountingRules'
import EditAccountingRules from '../EditAccountingRules'

const template = {
  allowedOffices: [{ id: 1, name: 'Head Office' }],
  allowedAccounts: [{ id: 10, name: 'Cash' }],
  allowedDebitTagOptions: [
    { id: 21, name: 'Loan Asset' },
    { id: 22, name: 'Fee Asset' },
  ],
  allowedCreditTagOptions: [{ id: 31, name: 'Fee Income' }],
}

const isChecked = (label: string) =>
  screen.getByLabelText(label).getAttribute('aria-checked') === 'true'

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/accounting/accounting-rules/create"
          element={<CreateAccountingRule />}
        />
        <Route
          path="/accounting/accounting-rules/edit/:id"
          element={<EditAccountingRules />}
        />
        <Route
          path="/accounting/accounting-rules"
          element={<div>Rules list</div>}
        />
      </Routes>
    </MemoryRouter>
  )

describe('accounting rule tags', () => {
  beforeEach(() => {
    templateMock.mockResolvedValue({ data: template })
    createMock.mockResolvedValue({ data: {} })
    updateMock.mockResolvedValue({ data: {} })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('creates a rule with debit tags and a fixed credit account', async () => {
    renderAt('/accounting/accounting-rules/create')

    fireEvent.change((await screen.findAllByRole('textbox'))[0], {
      target: { value: 'Fee rule' },
    })
    fireEvent.change(screen.getByLabelText('Office*'), {
      target: { value: '1' },
    })
    fireEvent.click(
      screen.getByLabelText('List of Accounts', {
        selector: '#debit-list',
      })
    )

    const submit = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Submit',
    })
    expect(submit.disabled).toBe(true)

    fireEvent.click(screen.getByLabelText('Fee Asset'))
    fireEvent.click(screen.getByLabelText('Multiple Debit Entries Allowed'))
    fireEvent.change(screen.getByLabelText('Account to Credit'), {
      target: { value: '10' },
    })
    expect(submit.disabled).toBe(false)
    fireEvent.click(submit)

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1))
    expect(createMock.mock.calls[0][0]).toEqual({
      name: 'Fee rule',
      description: '',
      officeId: 1,
      accountToCredit: 10,
      debitTags: [22],
      allowMultipleDebitEntries: true,
      allowMultipleCreditEntries: false,
    })
  })

  it('loads the saved tags when editing a rule', async () => {
    retrieveMock.mockResolvedValue({
      data: {
        id: 5,
        name: 'Fee rule',
        officeId: 1,
        debitTags: [{ id: 1, tag: { id: 21, name: 'Loan Asset' } }],
        allowMultipleDebitEntries: false,
        creditTags: [{ id: 2, tag: { id: 31, name: 'Fee Income' } }],
        allowMultipleCreditEntries: true,
      },
    })
    renderAt('/accounting/accounting-rules/edit/5')

    await screen.findByLabelText('Loan Asset')
    expect(isChecked('Loan Asset')).toBe(true)
    expect(isChecked('Fee Asset')).toBe(false)
    expect(isChecked('Fee Income')).toBe(true)
    expect(isChecked('Multiple Credit Entries Allowed')).toBe(true)

    fireEvent.click(screen.getByLabelText('Fee Asset'))
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1))
    expect(updateMock.mock.calls[0][0]).toBe(5)
    expect(updateMock.mock.calls[0][1]).toEqual({
      name: 'Fee rule',
      officeId: 1,
      description: '',
      debitTags: [21, 22],
      creditTags: [31],
      allowMultipleDebitEntries: false,
      allowMultipleCreditEntries: true,
    })
  })

  it.each(['debit', 'credit'])(
    'keeps Submit disabled when the %s side goes back to a fixed account without one',
    async side => {
      renderAt('/accounting/accounting-rules/create')

      fireEvent.change((await screen.findAllByRole('textbox'))[0], {
        target: { value: 'Fee rule' },
      })
      fireEvent.change(screen.getByLabelText('Office*'), {
        target: { value: '1' },
      })
      const other = side === 'debit' ? 'Credit' : 'Debit'
      fireEvent.change(screen.getByLabelText(`Account to ${other}`), {
        target: { value: '10' },
      })
      fireEvent.click(
        screen.getByLabelText('List of Accounts', { selector: `#${side}-list` })
      )
      fireEvent.click(
        screen.getByLabelText(side === 'debit' ? 'Fee Asset' : 'Fee Income')
      )
      const submit = screen.getByRole<HTMLButtonElement>('button', {
        name: 'Submit',
      })
      expect(submit.disabled).toBe(false)

      fireEvent.click(
        screen.getByLabelText('Fixed Account', { selector: `#${side}-fixed` })
      )
      expect(submit.disabled).toBe(true)
    }
  )

  it.each(['debit', 'credit'])(
    'turns multiple %s entries off when a tag side becomes a fixed account',
    async side => {
      retrieveMock.mockResolvedValue({
        data: {
          id: 5,
          name: 'Fee rule',
          officeId: 1,
          debitTags: [{ id: 1, tag: { id: 21, name: 'Loan Asset' } }],
          allowMultipleDebitEntries: true,
          creditTags: [{ id: 2, tag: { id: 31, name: 'Fee Income' } }],
          allowMultipleCreditEntries: true,
        },
      })
      renderAt('/accounting/accounting-rules/edit/5')
      await screen.findByLabelText('Loan Asset')

      fireEvent.click(
        screen.getByLabelText('Fixed Account', { selector: `#${side}-fixed` })
      )
      const label = side === 'debit' ? 'Account to Debit' : 'Account to Credit'
      fireEvent.change(screen.getByLabelText(label), {
        target: { value: '10' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

      await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1))
      const payload = updateMock.mock.calls[0][1]
      if (side === 'debit') {
        expect(payload).toMatchObject({
          accountToDebit: 10,
          allowMultipleDebitEntries: false,
          creditTags: [31],
          allowMultipleCreditEntries: true,
        })
        expect(payload).not.toHaveProperty('debitTags')
      } else {
        expect(payload).toMatchObject({
          accountToCredit: 10,
          allowMultipleCreditEntries: false,
          debitTags: [21],
          allowMultipleDebitEntries: true,
        })
        expect(payload).not.toHaveProperty('creditTags')
      }
    }
  )

  it('keeps saved tags visible when the template fails to load', async () => {
    templateMock.mockRejectedValue(new Error('template down'))
    retrieveMock.mockResolvedValue({
      data: {
        id: 5,
        name: 'Fee rule',
        officeId: 1,
        debitTags: [{ id: 1, tag: { id: 21, name: 'Loan Asset' } }],
        creditAccounts: [{ id: 10, name: 'Cash' }],
      },
    })
    renderAt('/accounting/accounting-rules/edit/5')

    await screen.findByLabelText('Loan Asset')
    expect(isChecked('Loan Asset')).toBe(true)
    expect(screen.queryByText(/No debit tags are set up/)).toBeNull()
  })

  it('names each tag group for assistive technology', async () => {
    renderAt('/accounting/accounting-rules/create')
    fireEvent.click(
      await screen.findByLabelText('List of Accounts', {
        selector: '#debit-list',
      })
    )

    const group = screen.getByRole('group', { name: 'Debit Tags*' })
    expect(group.getAttribute('aria-describedby')).toBe('debit-tags-hint')
    expect(screen.getByText('Select at least one tag.')).toBeTruthy()
  })
})
