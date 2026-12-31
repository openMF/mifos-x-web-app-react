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
import {
  MemoryRouter,
  Outlet,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import savings from '@/locales/en-US/savings.json'

const mocks = vi.hoisted(() => ({
  account: vi.fn(),
  transaction: vi.fn(),
  command: vi.fn(),
  report: vi.fn(),
  post: vi.fn(),
  reload: vi.fn(),
  transfer: vi.fn(),
  context: {} as Record<string, unknown>,
  denied: new Set<string>(),
}))

vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))
vi.mock('@/lib/axios', () => ({ default: { post: mocks.post } }))
vi.mock('@/lib/business-date', () => ({
  businessDateInputValue: () => Promise.resolve('2026-12-10'),
}))
vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({ can: (code: string) => !mocks.denied.has(code) }),
}))
vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  SavingsAccountApi: class {
    retrieveOne25 = mocks.account
  },
  SavingsAccountTransactionsApi: class {
    retrieveOne24 = mocks.transaction
    adjustTransaction1 = mocks.command
  },
  AccountTransfersApi: class {
    retrieveOne9 = mocks.transfer
  },
  LoansApi: class {},
  RunReportsApi: class {
    runReport = mocks.report
  },
}))

import EditSavingsTransaction from '../EditSavingsTransaction'
import ExportSavingsTransactions from '../ExportSavingsTransactions'
import SavingProductTransactionTab from '../SavingProductTransactionTab'
import ViewSavingsTransaction from '../ViewSavingsTransaction'
import ViewSavingsTransactionReceipt from '../ViewSavingsTransactionReceipt'

const usd = { code: 'USD', displayLabel: 'US Dollar ($)', decimalPlaces: 2 }
const deposit = {
  id: 1,
  date: [2026, 12, 1],
  transactionType: { value: 'Deposit', deposit: true },
  amount: 100,
  runningBalance: 100,
  currency: usd,
}
const withdrawal = {
  ...deposit,
  id: 2,
  transactionType: { value: 'Withdrawal', withdrawal: true },
  amount: 30,
  runningBalance: 70,
}
const reversed = { ...deposit, id: 3, reversed: true }
const accrual = {
  ...deposit,
  id: 4,
  transactionType: { value: 'Accrual', accrual: true },
}
const hold = {
  ...deposit,
  id: 6,
  transactionType: { value: 'On Hold', amountHold: true },
  amount: 25,
  reasonForBlock: 'Court order',
}

const Shell = () => (
  <Outlet
    context={{
      account: { accountNo: '000225', status: { active: true } },
      reload: mocks.reload,
      ...mocks.context,
    }}
  />
)
const Path = () => <output data-testid="path">{useLocation().pathname}</output>

const renderAt = (path: string, owner = 'clients') =>
  render(
    <MemoryRouter initialEntries={[`/${owner}/7/savings-accounts/225/${path}`]}>
      <Path />
      <Routes>
        <Route
          path="/:owner/:groupId/savings-accounts/:accountId"
          element={<Shell />}
        >
          <Route
            path="transactions"
            element={<SavingProductTransactionTab />}
          />
          <Route
            path="transactions/export"
            element={<ExportSavingsTransactions />}
          />
          <Route
            path="transactions/:transactionId"
            element={<ViewSavingsTransaction />}
          />
          <Route
            path="transactions/:transactionId/edit"
            element={<EditSavingsTransaction />}
          />
          <Route
            path="transactions/:transactionId/receipt"
            element={<ViewSavingsTransactionReceipt />}
          />
        </Route>
      </Routes>
    </MemoryRouter>
  )

const path = () => screen.getByTestId('path').textContent
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const rowOf = (type: string) => screen.getByText(type).closest('tr')!
const pdf = () => new Blob(['%PDF-1.4'], { type: 'application/pdf' })

beforeAll(() => {
  i18next.addResourceBundle('en-US', 'savings', savings)
  URL.createObjectURL = vi.fn(() => 'blob:report')
  URL.revokeObjectURL = vi.fn()
})

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  mocks.account.mockResolvedValue({
    data: {
      status: { active: true },
      currency: usd,
      transactions: [deposit, withdrawal, reversed, accrual, hold],
    },
  })
  mocks.transaction.mockResolvedValue({ data: deposit })
  mocks.command.mockResolvedValue({ data: { resourceId: 1 } })
})

afterEach(() => {
  cleanup()
  mocks.denied.clear()
  mocks.context = {}
  vi.clearAllMocks()
})

describe('Transactions tab', () => {
  it('puts the amount in the debit or the credit column', async () => {
    renderAt('transactions')
    await screen.findByText('Withdrawal')
    const cells = within(rowOf('Withdrawal')).getAllByRole('cell')
    expect(cells.slice(5, 8).map(c => c.textContent)).toEqual([
      '$30.00',
      '—',
      '$70.00',
    ])
  })

  it('hides reversed transactions and accruals', async () => {
    renderAt('transactions')
    await screen.findByText('Accrual')
    expect(screen.getAllByText('Deposit')).toHaveLength(2)

    fireEvent.click(screen.getByLabelText('Hide Reversed'))
    expect(screen.getAllByText('Deposit')).toHaveLength(1)
    fireEvent.click(screen.getByLabelText('Hide Accruals'))
    expect(screen.queryByText('Accrual')).toBeNull()
  })

  it('shows an error with a retry when loading fails', async () => {
    mocks.account.mockRejectedValueOnce(new Error('down'))
    renderAt('transactions')
    expect((await screen.findByRole('alert')).textContent).toContain(
      "Couldn't load the transactions."
    )
    expect(screen.queryByText('No transactions')).toBeNull()

    fireEvent.click(button('Retry'))
    expect(await screen.findByText('Withdrawal')).toBeTruthy()
  })

  it.each(['clients', 'groups'])(
    'opens a transaction and the export page under %s',
    async owner => {
      renderAt('transactions', owner)
      await screen.findByText('Withdrawal')
      fireEvent.click(
        within(rowOf('Withdrawal')).getByRole('button', { name: 'View' })
      )
      expect(path()).toBe(`/${owner}/7/savings-accounts/225/transactions/2`)
      cleanup()

      renderAt('transactions', owner)
      await screen.findByText('Withdrawal')
      fireEvent.click(button('Export'))
      expect(path()).toBe(
        `/${owner}/7/savings-accounts/225/transactions/export`
      )
    }
  )

  it('lists the amounts on hold and releases one', async () => {
    renderAt('transactions')
    await screen.findByText('Court order')
    fireEvent.click(button('Release Amount'))
    fireEvent.click(button('Confirm'))

    await waitFor(() => expect(mocks.account).toHaveBeenCalledTimes(2))
    expect(mocks.command).toHaveBeenCalledWith(225, 6, {}, 'releaseAmount')
    expect(mocks.reload).toHaveBeenCalledTimes(1)
  })

  it('ignores a transfer check that ends after a refresh', async () => {
    const fromTransfer = { ...deposit, id: 8, transfer: { id: 9 } }
    const load = (reversedNow: boolean) => ({
      data: {
        status: { active: true },
        currency: usd,
        transactions: [{ ...fromTransfer, reversed: reversedNow }, hold],
      },
    })
    mocks.account
      .mockResolvedValueOnce(load(false))
      .mockResolvedValueOnce(load(false))
    let answer: (value: unknown) => void = () => undefined
    mocks.transfer.mockReturnValueOnce(
      new Promise(resolve => {
        answer = resolve
      })
    )
    renderAt('transactions')
    const more = await screen.findByRole('button', {
      name: 'More actions for transaction 8',
    })
    fireEvent.pointerDown(more, { button: 0, ctrlKey: false })
    await screen.findByRole('menuitem', { name: 'View Receipt' })
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })

    // releasing an amount loads the list again
    fireEvent.click(
      await screen.findByRole('button', { name: 'Release Amount' })
    )
    fireEvent.click(button('Confirm'))
    await waitFor(() => expect(mocks.account).toHaveBeenCalledTimes(2))

    // the check of the first load ends now, the one of this load never does
    mocks.transfer.mockReturnValue(new Promise(() => undefined))
    await act(async () => answer({ data: { fromAccountType: { id: 2 } } }))
    fireEvent.pointerDown(
      await screen.findByRole('button', {
        name: 'More actions for transaction 8',
      }),
      { button: 0, ctrlKey: false }
    )
    await screen.findByRole('menuitem', { name: 'View Receipt' })
    expect(screen.queryByRole('menuitem', { name: 'Undo Transfer' })).toBeNull()
  })

  it('offers no release without the permission', async () => {
    mocks.denied.add('RELEASEAMOUNT_SAVINGSACCOUNT')
    renderAt('transactions')
    await screen.findByText('Court order')
    expect(screen.queryByRole('button', { name: 'Release Amount' })).toBeNull()
  })
})

describe('View Transaction', () => {
  it('undoes the transaction and returns to the list', async () => {
    renderAt('transactions/1')
    fireEvent.click(
      await screen.findByRole('button', { name: 'Undo Transaction' })
    )
    fireEvent.click(button('Confirm'))

    await waitFor(() =>
      expect(path()).toBe('/clients/7/savings-accounts/225/transactions')
    )
    expect(mocks.command.mock.calls[0][3]).toBe('undo')
    expect(mocks.reload).toHaveBeenCalled()
  })

  it('keeps the dialog open with the reason when undo fails', async () => {
    mocks.command.mockRejectedValue({
      response: { data: { errors: [{ defaultUserMessage: 'Not allowed' }] } },
    })
    renderAt('transactions/1')
    fireEvent.click(
      await screen.findByRole('button', { name: 'Undo Transaction' })
    )
    fireEvent.click(button('Confirm'))
    expect((await screen.findByRole('alert')).textContent).toBe('Not allowed')
    expect(path()).toContain('/transactions/1')
  })

  it('sends nothing after a sign in to another tenant', async () => {
    mocks.context = { isSameTarget: () => false }
    renderAt('transactions/1')
    fireEvent.click(
      await screen.findByRole('button', { name: 'Undo Transaction' })
    )
    fireEvent.click(button('Confirm'))
    expect(mocks.command).not.toHaveBeenCalled()
  })

  it('offers no undo while the account is not active', async () => {
    mocks.context = { account: { status: { active: false } } }
    renderAt('transactions/1')
    await screen.findByText('Transaction 1')
    expect(
      screen.queryByRole('button', { name: 'Undo Transaction' })
    ).toBeNull()
  })

  it('offers Undo Transfer instead of Undo and Edit for a transfer', async () => {
    mocks.transaction.mockResolvedValue({
      data: { ...withdrawal, transfer: { id: 9 } },
    })
    renderAt('transactions/2')
    await screen.findByRole('button', { name: 'Undo Transfer' })
    expect(
      screen.queryByRole('button', { name: 'Undo Transaction' })
    ).toBeNull()
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
  })

  it('hides the actions the user may not do', async () => {
    mocks.denied.add('ADJUSTTRANSACTION_SAVINGSACCOUNT')
    mocks.denied.add('UNDOTRANSACTION_SAVINGSACCOUNT')
    renderAt('transactions/1')
    await screen.findByText('Transaction 1')
    expect(
      screen.queryByRole('button', { name: 'Undo Transaction' })
    ).toBeNull()
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
  })
})

describe('Edit Transaction', () => {
  it('keeps the payment details and opens the new transaction', async () => {
    mocks.transaction.mockResolvedValue({
      data: {
        ...deposit,
        paymentTypeOptions: [{ id: 1, name: 'Cash' }],
        paymentDetailData: {
          paymentType: { id: 1, name: 'Cash' },
          receiptNumber: 'R-1',
        },
      },
    })
    mocks.command.mockResolvedValue({ data: { resourceId: 12 } })
    renderAt('transactions/1/edit')

    fireEvent.change(await screen.findByLabelText('Amount*'), {
      target: { value: '150' },
    })
    // hiding the fields does not remove what was saved
    fireEvent.click(screen.getByLabelText('Show payment details'))
    fireEvent.click(button('Submit'))

    await waitFor(() =>
      expect(path()).toBe('/clients/7/savings-accounts/225/transactions/12')
    )
    expect(mocks.command).toHaveBeenCalledWith(
      225,
      1,
      {
        transactionDate: '2026-12-01',
        transactionAmount: 150,
        dateFormat: 'yyyy-MM-dd',
        locale: 'en',
        paymentTypeId: 1,
        receiptNumber: 'R-1',
      },
      'modify'
    )
  })

  it('needs a payment type, as Fineract does', async () => {
    renderAt('transactions/1/edit')
    await screen.findByLabelText('Amount*')
    expect(button('Submit')).toHaveProperty('disabled', true)
  })

  it('shows no form for a transaction Fineract does not edit', async () => {
    mocks.transaction.mockResolvedValue({ data: reversed })
    renderAt('transactions/3/edit')
    expect((await screen.findByRole('alert')).textContent).toContain(
      "can't be edited"
    )
    expect(screen.queryByLabelText('Amount*')).toBeNull()
  })
})

describe('Receipt and export', () => {
  it('shows the receipt PDF', async () => {
    mocks.report.mockResolvedValue({
      data: pdf(),
      headers: { 'content-type': 'application/pdf' },
    })
    renderAt('transactions/1/receipt')
    const frame = await screen.findByTitle('Receipt for Transaction 1')
    expect(frame.getAttribute('src')).toBe('blob:report')
    expect(mocks.report.mock.calls[0][0]).toBe('Savings Transaction Receipt')
    expect(mocks.report.mock.calls[0][2].params).toMatchObject({
      'output-type': 'PDF',
      R_transactionId: '1',
    })
  })

  it('never shows an answer that is not a PDF', async () => {
    mocks.report.mockResolvedValue({
      data: new Blob(['<script></script>'], { type: 'text/html' }),
      headers: { 'content-type': 'text/html' },
    })
    renderAt('transactions/1/receipt')
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(document.querySelector('iframe')).toBeNull()
  })

  it('shows no receipt for a transaction of another account', async () => {
    mocks.transaction.mockResolvedValue({ data: { ...deposit, accountId: 9 } })
    renderAt('transactions/1/receipt')
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(mocks.report).not.toHaveBeenCalled()
  })

  it('offers a retry on export when the account could not be loaded', () => {
    mocks.context = { account: undefined, loadFailed: true }
    renderAt('transactions/export')
    expect(screen.getByRole('alert').textContent).toContain(
      "Couldn't load the savings account."
    )
    fireEvent.click(button('Retry'))
    expect(mocks.reload).toHaveBeenCalledTimes(1)
  })

  it('runs the report for the dates and the account number', async () => {
    mocks.report.mockResolvedValue({
      data: pdf(),
      headers: { 'content-type': 'application/pdf' },
    })
    renderAt('transactions/export')
    fireEvent.change(screen.getByLabelText('From Date*'), {
      target: { value: '2026-12-01' },
    })
    fireEvent.change(screen.getByLabelText('To Date*'), {
      target: { value: '2026-12-10' },
    })
    fireEvent.click(button('Generate Report'))
    expect(await screen.findByTitle('Export Transactions')).toBeTruthy()
    expect(mocks.report.mock.calls[0][2].params).toMatchObject({
      R_startDate: '2026-12-01',
      R_endDate: '2026-12-10',
      R_savingsAccountId: '000225',
    })
  })
})
