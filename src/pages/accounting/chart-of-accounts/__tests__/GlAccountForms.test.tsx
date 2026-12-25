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

const {
  retrieveNewAccountDetails,
  createGLAccount1,
  retreiveAccount,
  updateGLAccount1,
} = vi.hoisted(() => ({
  retrieveNewAccountDetails: vi.fn(),
  createGLAccount1: vi.fn(),
  retreiveAccount: vi.fn(),
  updateGLAccount1: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  GeneralLedgerAccountApi: class {
    retrieveNewAccountDetails = retrieveNewAccountDetails
    createGLAccount1 = createGLAccount1
    retreiveAccount = retreiveAccount
    updateGLAccount1 = updateGLAccount1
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

import CreateGlAccounts from '../CreateGlAccounts'
import EditGlAccounts from '../EditGlAccounts'
import { getGlAccountTypeOptions } from '../glAccountTemplateOptions'

const mockTemplate = {
  accountTypeOptions: [
    { id: 1, value: 'Asset' },
    { id: 2, value: 'Liability' },
    { id: 4, value: 'Income' },
    { id: 5, value: 'Expense' },
  ],
  usageOptions: [
    { id: 1, value: 'Detail' },
    { id: 2, value: 'Header' },
  ],
  assetHeaderAccountOptions: [{ id: 10, name: 'Cash Header' }],
  liabilityHeaderAccountOptions: [{ id: 20, name: 'Payables Header' }],
  equityHeaderAccountOptions: [{ id: 30, name: 'Equity Header' }],
  incomeHeaderAccountOptions: [
    { id: 7, name: 'Self Header Account' },
    { id: 40, name: 'Interest Income Header' },
  ],
  expenseHeaderAccountOptions: [{ id: 50, name: 'Operating Expense Header' }],
  allowedAssetsTagOptions: [{ id: 101, name: 'Asset Tag' }],
  allowedLiabilitiesTagOptions: [{ id: 201, name: 'Liability Tag' }],
  allowedEquityTagOptions: [{ id: 301, name: 'Equity Tag' }],
  allowedIncomeTagOptions: [{ id: 401, name: 'Income Tag' }],
  allowedExpensesTagOptions: [{ id: 501, name: 'Expense Tag' }],
}

describe('getGlAccountTypeOptions', () => {
  it('returns incomeHeaderAccountOptions and allowedIncomeTagOptions for Income (4)', () => {
    const result = getGlAccountTypeOptions(mockTemplate, '4')
    expect(result.parentOptions).toEqual([
      { id: 7, name: 'Self Header Account' },
      { id: 40, name: 'Interest Income Header' },
    ])
    expect(result.tagOptions).toEqual([{ id: 401, name: 'Income Tag' }])
  })

  it('returns empty parentOptions for Income when incomeHeaderAccountOptions is absent', () => {
    const withoutIncomeHeaders = {
      ...mockTemplate,
      incomeHeaderAccountOptions: undefined,
    }
    const result = getGlAccountTypeOptions(withoutIncomeHeaders, '4')
    expect(result.parentOptions).toEqual([])
    expect(result.tagOptions).toEqual([{ id: 401, name: 'Income Tag' }])
  })
})

describe('CreateGlAccounts', () => {
  beforeEach(() => {
    vi.spyOn(window, 'alert').mockImplementation(() => {})
    retrieveNewAccountDetails.mockResolvedValue({ data: mockTemplate })
    createGLAccount1.mockResolvedValue({ data: { resourceId: 99 } })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('populates incomeHeaderAccountOptions for ?parent=40&accountType=4 subledger links', async () => {
    render(
      <MemoryRouter
        initialEntries={[
          '/accounting/chart-of-accounts/gl-accounts/create?parent=40&accountType=4',
        ]}
      >
        <Routes>
          <Route
            path="/accounting/chart-of-accounts/gl-accounts/create"
            element={<CreateGlAccounts />}
          />
        </Routes>
      </MemoryRouter>
    )

    const parentSelect = (await screen.findByLabelText(
      'Parent'
    )) as HTMLSelectElement
    await waitFor(() => {
      expect(parentSelect.value).toBe('40')
    })
    expect(
      screen.getByRole('option', { name: 'Interest Income Header' })
    ).toBeTruthy()
  })

  it('clears stale parentId and tagId and loads Income headers when Account Type changes', async () => {
    render(
      <MemoryRouter
        initialEntries={['/accounting/chart-of-accounts/gl-accounts/create']}
      >
        <Routes>
          <Route
            path="/accounting/chart-of-accounts/gl-accounts/create"
            element={<CreateGlAccounts />}
          />
          <Route
            path="/accounting/chart-of-accounts"
            element={<p>Chart of Accounts</p>}
          />
        </Routes>
      </MemoryRouter>
    )

    await waitFor(() => expect(retrieveNewAccountDetails).toHaveBeenCalled())

    const typeSelect = screen.getByLabelText(
      'Account Type *'
    ) as HTMLSelectElement
    const usageSelect = screen.getByLabelText(
      'Account Usage *'
    ) as HTMLSelectElement
    const parentSelect = screen.getByLabelText('Parent') as HTMLSelectElement
    const tagSelect = screen.getByLabelText('Tag') as HTMLSelectElement

    fireEvent.change(typeSelect, { target: { value: '1' } })
    fireEvent.change(usageSelect, { target: { value: '1' } })
    fireEvent.change(screen.getByPlaceholderText('Enter account name'), {
      target: { value: 'Fee Income' },
    })
    fireEvent.change(screen.getByPlaceholderText('Enter GL Code'), {
      target: { value: '4001' },
    })

    expect(screen.getByRole('option', { name: 'Cash Header' })).toBeTruthy()
    fireEvent.change(parentSelect, { target: { value: '10' } })
    fireEvent.change(tagSelect, { target: { value: '101' } })
    expect(parentSelect.value).toBe('10')
    expect(tagSelect.value).toBe('101')

    // Switch Account Type from Asset (1) to Income (4)
    fireEvent.change(typeSelect, { target: { value: '4' } })

    expect(parentSelect.value).toBe('')
    expect(tagSelect.value).toBe('')
    expect(screen.queryByRole('option', { name: 'Cash Header' })).toBeNull()
    expect(
      screen.getByRole('option', { name: 'Interest Income Header' })
    ).toBeTruthy()
    expect(screen.getByRole('option', { name: 'Income Tag' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(await screen.findByText('Chart of Accounts')).toBeTruthy()
    expect(createGLAccount1).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 4,
        parentId: undefined,
        tagId: undefined,
      })
    )
  })
})

describe('EditGlAccounts', () => {
  beforeEach(() => {
    vi.spyOn(window, 'alert').mockImplementation(() => {})
    retrieveNewAccountDetails.mockResolvedValue({ data: mockTemplate })
    retreiveAccount.mockResolvedValue({
      data: {
        id: 7,
        type: { id: 4, value: 'Income' },
        usage: { id: 1, value: 'Detail' },
        name: 'Loan Fee Income',
        glCode: '4100',
        parentId: 40,
        tagId: { id: 401, name: 'Income Tag' },
        manualEntriesAllowed: true,
        description: '',
      },
    })
    updateGLAccount1.mockResolvedValue({ data: { resourceId: 7 } })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('loads incomeHeaderAccountOptions for existing Income account and clears stale Parent/Tag on type change', async () => {
    render(
      <MemoryRouter
        initialEntries={[
          '/accounting/chart-of-accounts/gl-accounts/view/7/edit',
        ]}
      >
        <Routes>
          <Route
            path="/accounting/chart-of-accounts/gl-accounts/view/:id/edit"
            element={<EditGlAccounts />}
          />
          <Route
            path="/accounting/chart-of-accounts"
            element={<p>Chart of Accounts</p>}
          />
        </Routes>
      </MemoryRouter>
    )

    const parentSelect = (await screen.findByLabelText(
      'Parent'
    )) as HTMLSelectElement
    const tagSelect = screen.getByLabelText('Tag') as HTMLSelectElement
    const typeSelect = screen.getByLabelText(
      'Account Type *'
    ) as HTMLSelectElement

    await waitFor(() => {
      expect(parentSelect.value).toBe('40')
      expect(tagSelect.value).toBe('401')
    })
    expect(
      screen.getByRole('option', { name: 'Interest Income Header' })
    ).toBeTruthy()
    // Self account (id=7) must be excluded from Parent options on edit
    expect(
      screen.queryByRole('option', { name: 'Self Header Account' })
    ).toBeNull()

    // Change Account Type from Income (4) to Expense (5)
    fireEvent.change(typeSelect, { target: { value: '5' } })

    expect(parentSelect.value).toBe('')
    expect(tagSelect.value).toBe('')
    expect(
      screen.queryByRole('option', { name: 'Interest Income Header' })
    ).toBeNull()
    expect(
      screen.getByRole('option', { name: 'Operating Expense Header' })
    ).toBeTruthy()
    expect(screen.getByRole('option', { name: 'Expense Tag' })).toBeTruthy()

    // Parent becomes required when an existing parent was cleared by a type change
    const requiredParentSelect = screen.getByLabelText(
      'Parent *'
    ) as HTMLSelectElement
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(updateGLAccount1).not.toHaveBeenCalled()
    expect(
      screen.queryByText('Chart of Accounts', { selector: 'p' })
    ).toBeNull()

    // Selecting a new parent allows submission
    fireEvent.change(requiredParentSelect, { target: { value: '50' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(
      await screen.findByText('Chart of Accounts', { selector: 'p' })
    ).toBeTruthy()
    expect(updateGLAccount1).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        type: 5,
        parentId: 50,
        tagId: undefined,
      })
    )
  })
})
