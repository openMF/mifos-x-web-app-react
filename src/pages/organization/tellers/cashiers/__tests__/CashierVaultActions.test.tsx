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

import organizationLocale from '@/locales/en-US/organization.json'
import commonLocale from '@/locales/en-US/common.json'

const {
  getCashierData1Mock,
  getCashierTxnTemplateMock,
  allocateCashToCashierMock,
  settleCashFromCashierMock,
  getTransactionsWithSummaryForCashierMock,
  retrieveCurrenciesMock,
  permissionsRef,
} = vi.hoisted(() => ({
  getCashierData1Mock: vi.fn(),
  getCashierTxnTemplateMock: vi.fn(),
  allocateCashToCashierMock: vi.fn(),
  settleCashFromCashierMock: vi.fn(),
  getTransactionsWithSummaryForCashierMock: vi.fn(),
  retrieveCurrenciesMock: vi.fn(),
  permissionsRef: { current: ['ALL_FUNCTIONS'] as string[] },
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  TellerCashManagementApi: class {
    getCashierData1 = getCashierData1Mock
    getCashierTxnTemplate = getCashierTxnTemplateMock
    allocateCashToCashier = allocateCashToCashierMock
    settleCashFromCashier = settleCashFromCashierMock
    getTransactionsWithSummaryForCashier =
      getTransactionsWithSummaryForCashierMock
  },
  CurrencyApi: class {
    retrieveCurrencies = retrieveCurrenciesMock
  },
}))

vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({
    permissions: permissionsRef.current,
    can: (perm?: string) =>
      !perm ||
      permissionsRef.current.includes('ALL_FUNCTIONS') ||
      permissionsRef.current.includes(perm),
  }),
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
    selectOptions: Array<{ id: string | number; name: string }>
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
          <option key={String(opt.id)} value={String(opt.id)}>
            {opt.name}
          </option>
        ))}
      </select>
    </label>
  ),
}))

import Cashiers from '../Cashiers'
import AllocateCash from '../AllocateCash'
import SettleCash from '../SettleCash'
import CashierTransactions from '../CashierTransactions'

describe('Cashier Vault Actions & Transactions (MXWAR-370)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    permissionsRef.current = ['ALL_FUNCTIONS']
    i18next.addResourceBundle(
      'en',
      'organization',
      organizationLocale,
      true,
      true
    )
    i18next.addResourceBundle('en', 'common', commonLocale, true, true)
  })

  afterEach(() => {
    cleanup()
  })

  it('shows Vault Actions in Cashiers list and gates Allocate/Settle by permission', async () => {
    getCashierData1Mock.mockResolvedValueOnce({
      data: {
        tellerId: 1,
        tellerName: 'Main Teller',
        officeName: 'Head Office',
        cashiers: [
          {
            id: 10,
            staffName: 'Priya Nair',
            description: 'Morning shift',
            startDate: '2026-12-01',
            endDate: '2026-12-31',
            isFullDay: true,
          },
        ],
      },
    })

    render(
      <MemoryRouter initialEntries={['/organization/tellers/1/cashiers']}>
        <Routes>
          <Route
            path="/organization/tellers/:id/cashiers"
            element={<Cashiers />}
          />
          <Route
            path="/organization/tellers/:id/cashiers/:cashierId/allocate"
            element={<div data-testid="allocate-route">Allocate Route</div>}
          />
        </Routes>
      </MemoryRouter>
    )

    const allocateBtn = await screen.findByRole('button', {
      name: 'Allocate cash to Priya Nair',
    })
    expect(
      screen.getByRole('button', { name: 'Settle cash from Priya Nair' })
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Show transactions for Priya Nair' })
    ).toBeTruthy()

    fireEvent.click(allocateBtn)
    await waitFor(() => {
      expect(screen.getByTestId('allocate-route')).toBeTruthy()
    })

    cleanup()

    // Without allocate/settle permissions, only Show Transactions stays visible
    permissionsRef.current = ['READ_TELLER']
    getCashierData1Mock.mockResolvedValueOnce({
      data: {
        tellerId: 1,
        tellerName: 'Main Teller',
        officeName: 'Head Office',
        cashiers: [{ id: 10, staffName: 'Priya Nair', isFullDay: true }],
      },
    })

    render(
      <MemoryRouter initialEntries={['/organization/tellers/1/cashiers']}>
        <Routes>
          <Route
            path="/organization/tellers/:id/cashiers"
            element={<Cashiers />}
          />
        </Routes>
      </MemoryRouter>
    )

    await screen.findByText('Priya Nair')
    expect(
      screen.queryByRole('button', { name: 'Allocate cash to Priya Nair' })
    ).toBeNull()
    expect(
      screen.queryByRole('button', { name: 'Settle cash from Priya Nair' })
    ).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Show transactions for Priya Nair' })
    ).toBeTruthy()
  })

  it('validates and submits Allocate Cash with Fineract date formatting', async () => {
    getCashierTxnTemplateMock.mockResolvedValueOnce({
      data: {
        officeName: 'Head Office',
        tellerName: 'Main Teller',
        cashierName: 'Priya Nair',
        startDate: [2026, 12, 1],
        endDate: [2026, 12, 31],
        currencyOptions: [
          { code: 'USD', name: 'US Dollar', displayLabel: 'US Dollar ($)' },
          {
            code: 'INR',
            name: 'Indian Rupee',
            displayLabel: 'Indian Rupee (₹)',
          },
        ],
      },
    })
    allocateCashToCashierMock.mockResolvedValueOnce({ data: { resourceId: 5 } })

    render(
      <MemoryRouter
        initialEntries={['/organization/tellers/1/cashiers/10/allocate']}
      >
        <Routes>
          <Route
            path="/organization/tellers/:id/cashiers/:cashierId/allocate"
            element={<AllocateCash />}
          />
          <Route
            path="/organization/tellers/:id/cashiers/:cashierId/transactions"
            element={<div data-testid="txns-route">Transactions Page</div>}
          />
        </Routes>
      </MemoryRouter>
    )

    const currencySelect = await screen.findByLabelText('Currency*')
    fireEvent.click(screen.getByRole('button', { name: 'Allocate Cash' }))
    expect(screen.getByRole('alert').textContent).toBe('Select a currency.')

    fireEvent.change(currencySelect, { target: { value: 'USD' } })
    fireEvent.change(screen.getByLabelText('Date*'), {
      target: { value: '2026-12-20' },
    })
    fireEvent.change(screen.getByLabelText('Amount*'), {
      target: { value: '0' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Allocate Cash' }))
    expect(screen.getByRole('alert').textContent).toBe(
      'Enter an amount greater than 0.'
    )

    fireEvent.change(screen.getByLabelText('Amount*'), {
      target: { value: '2500' },
    })
    fireEvent.change(screen.getByLabelText('Notes/Comments*'), {
      target: { value: 'Opening float' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Allocate Cash' }))

    await waitFor(() => {
      expect(screen.getByTestId('txns-route')).toBeTruthy()
    })

    expect(allocateCashToCashierMock).toHaveBeenCalledWith(1, 10, {
      txnDate: '20 December 2026',
      currencyCode: 'USD',
      txnAmount: 2500,
      txnNote: 'Opening float',
      dateFormat: 'dd MMMM yyyy',
      locale: 'en',
    })
  })

  it('submits Settle Cash and displays API error if settlement fails', async () => {
    getCashierTxnTemplateMock.mockResolvedValueOnce({
      data: {
        officeName: 'Head Office',
        tellerName: 'Main Teller',
        cashierName: 'Priya Nair',
        currencyOptions: [{ code: 'USD', displayLabel: 'US Dollar ($)' }],
      },
    })
    settleCashFromCashierMock.mockRejectedValueOnce({
      response: {
        data: { defaultUserMessage: 'Insufficient cashier balance' },
      },
    })

    render(
      <MemoryRouter
        initialEntries={['/organization/tellers/1/cashiers/10/settle']}
      >
        <Routes>
          <Route
            path="/organization/tellers/:id/cashiers/:cashierId/settle"
            element={<SettleCash />}
          />
        </Routes>
      </MemoryRouter>
    )

    await screen.findByLabelText('Currency*')
    fireEvent.change(screen.getByLabelText('Date*'), {
      target: { value: '2026-12-20' },
    })
    fireEvent.change(screen.getByLabelText('Amount*'), {
      target: { value: '1000' },
    })
    fireEvent.change(screen.getByLabelText('Notes/Comments*'), {
      target: { value: 'Vault drop' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Settle Cash' }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(
        'Insufficient cashier balance'
      )
    })

    expect(settleCashFromCashierMock).toHaveBeenCalledWith(1, 10, {
      txnDate: '20 December 2026',
      currencyCode: 'USD',
      txnAmount: 1000,
      txnNote: 'Vault drop',
      dateFormat: 'dd MMMM yyyy',
      locale: 'en',
    })
  })

  it('loads Cashier Transactions summary, filters rows, and switches currencies safely', async () => {
    retrieveCurrenciesMock.mockResolvedValueOnce({
      data: {
        selectedCurrencyOptions: [
          { code: 'USD', name: 'US Dollar', displayLabel: 'US Dollar ($)' },
          {
            code: 'INR',
            name: 'Indian Rupee',
            displayLabel: 'Indian Rupee (₹)',
          },
        ],
      },
    })
    getTransactionsWithSummaryForCashierMock
      .mockResolvedValueOnce({
        data: {
          officeName: 'Head Office',
          tellerName: 'Main Teller',
          cashierName: 'Priya Nair',
          sumCashAllocation: 5000,
          sumInwardCash: 1200,
          sumOutwardCash: 700,
          sumCashSettlement: 1000,
          netCash: 4500,
          cashierTransactions: {
            totalFilteredRecords: 2,
            pageItems: [
              {
                id: 1,
                txnDate: [2026, 12, 18],
                txnType: { id: 101, value: 'Allocate Cash' },
                txnAmount: 5000,
                txnNote: 'Opening float',
              },
              {
                id: 2,
                txnDate: [2026, 12, 19],
                txnType: { id: 102, value: 'Settle Cash' },
                txnAmount: 1000,
                txnNote: 'Evening settlement',
              },
            ],
          },
        },
      })
      .mockResolvedValueOnce({
        data: {
          officeName: 'Head Office',
          tellerName: 'Main Teller',
          cashierName: 'Priya Nair',
          sumCashAllocation: 0,
          sumInwardCash: 0,
          sumOutwardCash: 0,
          sumCashSettlement: 0,
          netCash: 0,
          cashierTransactions: {
            totalFilteredRecords: 0,
            pageItems: [],
          },
        },
      })

    render(
      <MemoryRouter
        initialEntries={['/organization/tellers/1/cashiers/10/transactions']}
      >
        <Routes>
          <Route
            path="/organization/tellers/:id/cashiers/:cashierId/transactions"
            element={<CashierTransactions />}
          />
        </Routes>
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByTestId('cashier-net-cash').textContent).toContain(
        '[USD]'
      )
    })
    expect(screen.getByText('Opening float')).toBeTruthy()
    expect(screen.getByText('Evening settlement')).toBeTruthy()

    // Filter rows client-side (also matches formatted displayed amount)
    fireEvent.change(screen.getByLabelText('Filter'), {
      target: { value: 'Evening' },
    })
    expect(screen.queryByText('Opening float')).toBeNull()
    expect(screen.getByText('Evening settlement')).toBeTruthy()

    const formattedAllocation = (5000).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
    fireEvent.change(screen.getByLabelText('Filter'), {
      target: { value: formattedAllocation },
    })
    expect(screen.getByText('Opening float')).toBeTruthy()
    expect(screen.queryByText('Evening settlement')).toBeNull()
    fireEvent.change(screen.getByLabelText('Filter'), {
      target: { value: '' },
    })

    // Switch currency
    fireEvent.change(screen.getByLabelText('Currency'), {
      target: { value: 'INR' },
    })
    await waitFor(() => {
      expect(getTransactionsWithSummaryForCashierMock).toHaveBeenLastCalledWith(
        1,
        10,
        'INR',
        0,
        10
      )
    })
    expect(
      await screen.findByText('No transactions found for this currency.')
    ).toBeTruthy()
  })

  it('uses currency decimalPlaces, hides stale summary while switching currency, and distinguishes page-filter misses', async () => {
    let resolveInr!: (value: { data: Record<string, unknown> }) => void
    retrieveCurrenciesMock.mockResolvedValueOnce({
      data: {
        selectedCurrencyOptions: [
          {
            code: 'KWD',
            name: 'Kuwaiti Dinar',
            displayLabel: 'Kuwaiti Dinar (KD)',
            decimalPlaces: 3,
          },
          {
            code: 'INR',
            name: 'Indian Rupee',
            displayLabel: 'Indian Rupee (₹)',
            decimalPlaces: 2,
          },
        ],
      },
    })
    getTransactionsWithSummaryForCashierMock
      .mockResolvedValueOnce({
        data: {
          officeName: 'Head Office',
          tellerName: 'Main Teller',
          cashierName: 'Priya Nair',
          sumCashAllocation: 1.234,
          sumInwardCash: 0,
          sumOutwardCash: 0,
          sumCashSettlement: 0,
          netCash: 1.234,
          cashierTransactions: {
            totalFilteredRecords: 20,
            pageItems: [
              {
                id: 1,
                txnDate: [2026, 12, 18],
                txnType: { id: 101, value: 'Allocate Cash' },
                txnAmount: 1.234,
                txnNote: 'Precision float',
              },
            ],
          },
        },
      })
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveInr = resolve
          })
      )

    render(
      <MemoryRouter
        initialEntries={['/organization/tellers/1/cashiers/10/transactions']}
      >
        <Routes>
          <Route
            path="/organization/tellers/:id/cashiers/:cashierId/transactions"
            element={<CashierTransactions />}
          />
        </Routes>
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByTestId('cashier-net-cash').textContent).toContain(
        '1.234 [KWD]'
      )
    })

    // Filter with no match on current page shows page-scoped message instead of empty currency message
    fireEvent.change(screen.getByLabelText('Filter'), {
      target: { value: 'does-not-exist' },
    })
    expect(
      screen.getByText('No transactions on this page match your filter.')
    ).toBeTruthy()

    // Switching currency hides KWD summary immediately while INR is pending
    fireEvent.change(screen.getByLabelText('Currency'), {
      target: { value: 'INR' },
    })
    expect(screen.queryByTestId('cashier-net-cash')).toBeNull()

    await act(async () => {
      resolveInr({
        data: {
          officeName: 'Head Office',
          tellerName: 'Main Teller',
          cashierName: 'Priya Nair',
          netCash: 50,
          cashierTransactions: { totalFilteredRecords: 0, pageItems: [] },
        },
      })
    })

    await waitFor(() => {
      expect(screen.getByTestId('cashier-net-cash').textContent).toContain(
        '50.00 [INR]'
      )
    })
  })

  it('does not navigate after leaving AllocateCash while a submit is in flight', async () => {
    let resolveSubmit!: (value: { data: { resourceId: number } }) => void
    getCashierTxnTemplateMock.mockResolvedValueOnce({
      data: {
        officeName: 'Head Office',
        tellerName: 'Main Teller',
        cashierName: 'Priya Nair',
        currencyOptions: [{ code: 'USD', displayLabel: 'US Dollar ($)' }],
      },
    })
    allocateCashToCashierMock.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveSubmit = resolve
        })
    )

    const LeaveButton = () => {
      const navigate = useNavigate()
      return (
        <button
          type="button"
          onClick={() => navigate('/organization/tellers/1/cashiers')}
        >
          Leave Form
        </button>
      )
    }

    render(
      <MemoryRouter
        initialEntries={['/organization/tellers/1/cashiers/10/allocate']}
      >
        <LeaveButton />
        <Routes>
          <Route
            path="/organization/tellers/:id/cashiers/:cashierId/allocate"
            element={<AllocateCash />}
          />
          <Route
            path="/organization/tellers/:id/cashiers"
            element={<div data-testid="cashiers-route">Cashiers Page</div>}
          />
          <Route
            path="/organization/tellers/:id/cashiers/:cashierId/transactions"
            element={<div data-testid="txns-route">Transactions Page</div>}
          />
        </Routes>
      </MemoryRouter>
    )

    await screen.findByLabelText('Currency*')
    fireEvent.change(screen.getByLabelText('Date*'), {
      target: { value: '2026-12-20' },
    })
    fireEvent.change(screen.getByLabelText('Amount*'), {
      target: { value: '100' },
    })
    fireEvent.change(screen.getByLabelText('Notes/Comments*'), {
      target: { value: 'Early leave' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Allocate Cash' }))

    // Navigate away while keeping MemoryRouter mounted
    fireEvent.click(screen.getByRole('button', { name: 'Leave Form' }))
    expect(screen.getByTestId('cashiers-route')).toBeTruthy()

    await act(async () => {
      resolveSubmit({ data: { resourceId: 9 } })
      await Promise.resolve()
    })

    expect(screen.getByTestId('cashiers-route')).toBeTruthy()
    expect(screen.queryByTestId('txns-route')).toBeNull()
  })

  it('opens CashierTransactions on the submitted currency from navigation state', async () => {
    retrieveCurrenciesMock.mockResolvedValueOnce({
      data: {
        selectedCurrencyOptions: [
          { code: 'USD', name: 'US Dollar', displayLabel: 'US Dollar ($)' },
          {
            code: 'INR',
            name: 'Indian Rupee',
            displayLabel: 'Indian Rupee (₹)',
          },
        ],
      },
    })
    getTransactionsWithSummaryForCashierMock.mockResolvedValueOnce({
      data: {
        officeName: 'Head Office',
        tellerName: 'Main Teller',
        cashierName: 'Priya Nair',
        netCash: 250,
        cashierTransactions: { totalFilteredRecords: 0, pageItems: [] },
      },
    })

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/organization/tellers/1/cashiers/10/transactions',
            state: { currencyCode: 'INR' },
          },
        ]}
      >
        <Routes>
          <Route
            path="/organization/tellers/:id/cashiers/:cashierId/transactions"
            element={<CashierTransactions />}
          />
        </Routes>
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(getTransactionsWithSummaryForCashierMock).toHaveBeenCalledWith(
        1,
        10,
        'INR',
        0,
        10
      )
    })
    expect(screen.getByTestId('cashier-net-cash').textContent).toContain(
      '[INR]'
    )
  })
})
