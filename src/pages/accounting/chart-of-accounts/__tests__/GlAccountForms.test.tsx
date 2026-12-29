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

import CreateGlAccounts from '../CreateGlAccounts'
import EditGlAccounts from '../EditGlAccounts'
import {
  excludeAccountAndDescendants,
  getGlAccountTypeOptions,
} from '../glAccountTemplateOptions'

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
    { id: 41, name: 'Child Header Account', parentId: 7 },
    { id: 42, name: 'Grandchild Header Account', parentId: 41 },
    { id: 40, name: 'Interest Income Header' },
  ],
  expenseHeaderAccountOptions: [{ id: 50, name: 'Operating Expense Header' }],
  allowedAssetsTagOptions: [{ id: 101, name: 'Asset Tag' }],
  allowedLiabilitiesTagOptions: [{ id: 201, name: 'Liability Tag' }],
  allowedEquityTagOptions: [{ id: 301, name: 'Equity Tag' }],
  allowedIncomeTagOptions: [{ id: 401, name: 'Income Tag' }],
  allowedExpensesTagOptions: [{ id: 501, name: 'Expense Tag' }],
}

function selectOption(label: string, optionName: string) {
  const trigger = screen.getByLabelText(label)
  fireEvent.click(trigger)
  const option = screen.getByRole('option', { name: optionName })
  fireEvent.click(option)
}

describe('getGlAccountTypeOptions', () => {
  it('returns incomeHeaderAccountOptions and allowedIncomeTagOptions for Income (4)', () => {
    const result = getGlAccountTypeOptions(mockTemplate, '4')
    expect(result.parentOptions).toEqual([
      { id: 7, name: 'Self Header Account' },
      { id: 41, name: 'Child Header Account', parentId: 7 },
      { id: 42, name: 'Grandchild Header Account', parentId: 41 },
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

  it('excludes the current account and all descendants to prevent parent cycles', () => {
    const filtered = excludeAccountAndDescendants(
      mockTemplate.incomeHeaderAccountOptions,
      7
    )
    expect(filtered).toEqual([{ id: 40, name: 'Interest Income Header' }])
  })
})

describe('CreateGlAccounts', () => {
  beforeEach(() => {
    Element.prototype.hasPointerCapture = vi.fn(() => false)
    Element.prototype.releasePointerCapture = vi.fn()
    Element.prototype.scrollIntoView = vi.fn()
    vi.spyOn(window, 'alert').mockImplementation(() => {})
    retrieveNewAccountDetails.mockResolvedValue({ data: mockTemplate })
    createGLAccount1.mockResolvedValue({ data: { resourceId: 99 } })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('preserves ?parent=40&accountType=4 with real AppSelect even when template loads slowly', async () => {
    let resolveTemplate!: (val: { data: typeof mockTemplate }) => void
    retrieveNewAccountDetails.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveTemplate = resolve
        })
    )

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

    await waitFor(() => expect(retrieveNewAccountDetails).toHaveBeenCalled())
    resolveTemplate({ data: mockTemplate })

    await waitFor(() => {
      expect(screen.getByLabelText('Account Type *').textContent).toContain(
        'Income'
      )
      expect(screen.getByLabelText('Parent').textContent).toContain(
        'Interest Income Header'
      )
    })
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

    selectOption('Account Type *', 'Asset')
    selectOption('Account Usage *', 'Detail')
    fireEvent.change(screen.getByPlaceholderText('Enter account name'), {
      target: { value: 'Fee Income' },
    })
    fireEvent.change(screen.getByPlaceholderText('Enter GL Code'), {
      target: { value: '4001' },
    })

    selectOption('Parent', 'Cash Header')
    selectOption('Tag', 'Asset Tag')
    expect(screen.getByLabelText('Parent').textContent).toContain('Cash Header')
    expect(screen.getByLabelText('Tag').textContent).toContain('Asset Tag')

    // Switch Account Type from Asset (1) to Income (4)
    selectOption('Account Type *', 'Income')

    expect(screen.getByLabelText('Parent').textContent).toContain(
      'Select parent (optional)'
    )
    expect(screen.getByLabelText('Tag').textContent).toContain(
      'Select tag (optional)'
    )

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
    Element.prototype.hasPointerCapture = vi.fn(() => false)
    Element.prototype.releasePointerCapture = vi.fn()
    Element.prototype.scrollIntoView = vi.fn()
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

  it('preserves Parent/Tag with real AppSelect on slow template, excludes self and descendants, and requires new Parent/Tag on type change', async () => {
    let resolveTemplate!: (val: { data: typeof mockTemplate }) => void
    retrieveNewAccountDetails.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveTemplate = resolve
        })
    )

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

    await waitFor(() => expect(retreiveAccount).toHaveBeenCalled())
    resolveTemplate({ data: mockTemplate })

    await waitFor(() => {
      expect(screen.getByLabelText('Parent').textContent).toContain(
        'Interest Income Header'
      )
      expect(screen.getByLabelText('Tag').textContent).toContain('Income Tag')
    })

    // Self (id=7) and descendants (id=41, id=42) must be excluded from Parent options
    fireEvent.click(screen.getByLabelText('Parent'))
    expect(
      screen.getByRole('option', { name: 'Interest Income Header' })
    ).toBeTruthy()
    expect(
      screen.queryByRole('option', { name: 'Self Header Account' })
    ).toBeNull()
    expect(
      screen.queryByRole('option', { name: 'Child Header Account' })
    ).toBeNull()
    expect(
      screen.queryByRole('option', { name: 'Grandchild Header Account' })
    ).toBeNull()
    fireEvent.click(
      screen.getByRole('option', { name: 'Interest Income Header' })
    )

    // Change Account Type from Income (4) to Expense (5)
    selectOption('Account Type *', 'Expense')

    expect(screen.getByLabelText('Parent *').textContent).toContain(
      'Select a new parent'
    )
    expect(screen.getByLabelText('Tag *').textContent).toContain(
      'Select a new tag'
    )

    // Missing Parent * blocks submission
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(updateGLAccount1).not.toHaveBeenCalled()

    // Selecting only Parent * still blocks submission because Tag * was cleared
    selectOption('Parent *', 'Operating Expense Header')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(updateGLAccount1).not.toHaveBeenCalled()
    expect(
      screen.queryByText('Chart of Accounts', { selector: 'p' })
    ).toBeNull()

    // Selecting a new Tag * allows submission
    selectOption('Tag *', 'Expense Tag')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(
      await screen.findByText('Chart of Accounts', { selector: 'p' })
    ).toBeTruthy()
    expect(updateGLAccount1).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        type: 5,
        parentId: 50,
        tagId: 501,
      })
    )
  })

  it('allows saving and clears saved tag when changing to a type with no tag options', async () => {
    retrieveNewAccountDetails.mockResolvedValueOnce({
      data: {
        ...mockTemplate,
        allowedExpensesTagOptions: [],
      },
    })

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

    await waitFor(() => {
      expect(screen.getByLabelText('Tag').textContent).toContain('Income Tag')
    })

    // Change Account Type from Income (4) to Expense (5), which has no tag options
    selectOption('Account Type *', 'Expense')

    // Tag should remain optional (not required) when target type has no tag options
    expect(screen.getByLabelText('Tag').textContent).toContain(
      'Select tag (optional)'
    )

    // Selecting a valid Parent * allows submission without a tag
    selectOption('Parent *', 'Operating Expense Header')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(
      await screen.findByText('Chart of Accounts', { selector: 'p' })
    ).toBeTruthy()
    expect(updateGLAccount1).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        type: 5,
        parentId: 50,
        tagId: null,
      })
    )
  })
})
