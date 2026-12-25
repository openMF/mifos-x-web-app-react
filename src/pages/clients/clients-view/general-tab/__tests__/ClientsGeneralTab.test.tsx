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
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setTenantId } from '@/lib/http-client'
import clientsLocale from '@/locales/en-US/clients.json'

const {
  retrieveAssociatedAccountsMock,
  retrieveAllClientChargesMock,
  payOrWaiveClientChargeMock,
  canMock,
} = vi.hoisted(() => ({
  retrieveAssociatedAccountsMock: vi.fn(),
  retrieveAllClientChargesMock: vi.fn(),
  payOrWaiveClientChargeMock: vi.fn(),
  canMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ClientApi: class {
    retrieveAssociatedAccounts = retrieveAssociatedAccountsMock
  },
  ClientChargesApi: class {
    retrieveAllClientCharges = retrieveAllClientChargesMock
    payOrWaiveClientCharge = payOrWaiveClientChargeMock
  },
  RunReportsApi: class {
    runReport = async () => ({ data: { data: [] } })
  },
}))

vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({ can: canMock }),
}))

import ClientsGeneralTab from '../ClientsGeneralTab'

// what each request is sent with, so it goes to the tenant the page read from
const tenantDefault = {
  headers: { 'Fineract-Platform-TenantId': 'default' },
}

const renderTab = () =>
  render(
    <MemoryRouter initialEntries={['/clients/1/general']}>
      <Link to="/clients/2/general">Switch client</Link>
      <Link to="/clients/1/general">First client</Link>
      <Routes>
        <Route path="/clients/:id/general" element={<ClientsGeneralTab />} />
        <Route
          path="/clients/1/recurring-deposits-accounts/42/general"
          element={<h1>Recurring deposit account</h1>}
        />
        <Route
          path="/clients/:id/charges/overview"
          element={<h1>Charges overview page</h1>}
        />
        <Route
          path="/clients/:id/charges/:chargeId/pay"
          element={<h1>Pay charge page</h1>}
        />
      </Routes>
    </MemoryRouter>
  )

describe('ClientsGeneralTab account tables', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'clients')) {
      i18next.addResourceBundle('en-US', 'clients', clientsLocale)
    }
    vi.clearAllMocks()
    canMock.mockReturnValue(true)
    retrieveAllClientChargesMock.mockResolvedValue({ data: { pageItems: [] } })
  })

  afterEach(() => {
    cleanup()
  })

  it('shows the loan type value, falling back to the code', async () => {
    retrieveAssociatedAccountsMock.mockResolvedValue({
      data: {
        loanAccounts: [
          {
            id: 1,
            accountNo: '000000001',
            status: { active: true, code: 'loanStatusType.active' },
            loanType: { code: 'accountType.individual', value: 'Individual' },
          },
          {
            id: 2,
            accountNo: '000000002',
            status: { active: true, code: 'loanStatusType.active' },
            loanType: { code: 'accountType.jlg' },
          },
        ],
      },
    })

    renderTab()

    expect(await screen.findByText('Individual')).toBeTruthy()
    expect(screen.queryByText('accountType.individual')).toBeNull()
    expect(screen.getByText('accountType.jlg')).toBeTruthy()
  })

  it('opens a recurring deposit through its account-number link in a native row', async () => {
    retrieveAssociatedAccountsMock.mockResolvedValue({
      data: {
        savingsAccounts: [
          {
            id: 42,
            accountNo: '000000042',
            status: { active: true },
            depositType: { code: 'depositAccountType.recurringDeposit' },
          },
        ],
      },
    })

    renderTab()

    const row = await screen.findByRole('row', { name: /000000042/ })
    const accountNumber = within(row).getByRole('cell', { name: '000000042' })
    const link = within(accountNumber).getByRole('link', { name: '000000042' })
    expect(row.hasAttribute('tabindex')).toBe(false)
    expect(link.getAttribute('href')).toBe(
      '/clients/1/recurring-deposits-accounts/42/general'
    )

    fireEvent.click(link)
    expect(
      screen.getByRole('heading', { name: 'Recurring deposit account' })
    ).toBeTruthy()
  })

  it('hides the previous client’s recurring deposits while the next client loads', async () => {
    retrieveAssociatedAccountsMock
      .mockResolvedValueOnce({
        data: {
          savingsAccounts: [
            {
              id: 42,
              accountNo: '000000042',
              status: { active: true },
              depositType: { code: 'depositAccountType.recurringDeposit' },
            },
          ],
        },
      })
      .mockImplementationOnce(() => new Promise(() => {}))

    renderTab()
    expect(await screen.findByRole('link', { name: '000000042' })).toBeTruthy()

    fireEvent.click(screen.getByRole('link', { name: 'Switch client' }))

    expect(retrieveAssociatedAccountsMock).toHaveBeenLastCalledWith(2)
    expect(screen.queryByRole('link', { name: '000000042' })).toBeNull()
  })
})

describe('ClientsGeneralTab upcoming charges', () => {
  const fee = {
    id: 10,
    name: 'Membership fee',
    amount: 12,
    amountPaid: 5,
    amountWaived: 0,
    amountOutstanding: 7,
    isPaid: false,
    isWaived: false,
    currency: { code: 'USD', decimalPlaces: 2 },
  }

  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'clients')) {
      i18next.addResourceBundle('en-US', 'clients', clientsLocale)
    }
    vi.clearAllMocks()
    canMock.mockReturnValue(true)
    retrieveAssociatedAccountsMock.mockResolvedValue({ data: {} })
    retrieveAllClientChargesMock.mockResolvedValue({
      data: { pageItems: [fee] },
    })
    payOrWaiveClientChargeMock.mockResolvedValue({ data: {} })
  })

  afterEach(() => {
    cleanup()
  })

  it('loads only the charges still to pay', async () => {
    renderTab()

    expect(await screen.findByText('Membership fee')).toBeTruthy()
    expect(retrieveAllClientChargesMock).toHaveBeenCalledWith(
      1,
      undefined,
      true,
      undefined,
      undefined,
      tenantDefault
    )
  })

  it('opens the pay charge page from the $ icon', async () => {
    renderTab()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Pay Membership fee' })
    )

    expect(
      screen.getByRole('heading', { name: 'Pay charge page' })
    ).toBeTruthy()
  })

  it('opens the charges overview', async () => {
    renderTab()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Charges Overview' })
    )

    expect(
      screen.getByRole('heading', { name: 'Charges overview page' })
    ).toBeTruthy()
  })

  it('waives a charge from the list after confirming, then reloads the list', async () => {
    retrieveAllClientChargesMock
      .mockResolvedValueOnce({ data: { pageItems: [fee] } })
      .mockResolvedValueOnce({ data: { pageItems: [] } })

    renderTab()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Waive Membership fee' })
    )
    expect(payOrWaiveClientChargeMock).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Waive Charge' }))

    expect(await screen.findByText('Charge waived successfully.')).toBeTruthy()
    expect(payOrWaiveClientChargeMock).toHaveBeenCalledWith(
      1,
      10,
      {},
      'waive',
      tenantDefault
    )
    expect(retrieveAllClientChargesMock).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(screen.queryByText('Membership fee')).toBeNull())
  })

  it('keeps the charge listed when the waive was sent for a checker’s approval', async () => {
    payOrWaiveClientChargeMock.mockResolvedValue({
      data: { commandId: 63, rollbackTransaction: true },
    })

    renderTab()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Waive Membership fee' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Waive Charge' }))

    expect(
      await screen.findByText(/The waive was sent for approval/)
    ).toBeTruthy()
    expect(screen.queryByText('Charge waived successfully.')).toBeNull()
    expect(screen.getByText('Membership fee')).toBeTruthy()
  })

  it('hides the pay, waive and overview buttons without the permissions', async () => {
    canMock.mockReturnValue(false)

    renderTab()

    expect(await screen.findByText('Membership fee')).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Pay Membership fee' })
    ).toBeNull()
    expect(
      screen.queryByRole('button', { name: 'Waive Membership fee' })
    ).toBeNull()
    expect(
      screen.queryByRole('button', { name: 'Charges Overview' })
    ).toBeNull()
  })

  it('shows only the pay button when only paying is allowed', async () => {
    canMock.mockImplementation(
      (code?: string) => !code || code === 'PAY_CLIENTCHARGE'
    )

    renderTab()

    expect(
      await screen.findByRole('button', { name: 'Pay Membership fee' })
    ).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Waive Membership fee' })
    ).toBeNull()
  })

  it('shows only the waive button when only waiving is allowed', async () => {
    canMock.mockImplementation(
      (code?: string) => !code || code === 'WAIVE_CLIENTCHARGE'
    )

    renderTab()

    expect(
      await screen.findByRole('button', { name: 'Waive Membership fee' })
    ).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Pay Membership fee' })
    ).toBeNull()
  })

  it('says when the charges could not be reloaded after a waive, and can try again', async () => {
    retrieveAllClientChargesMock
      .mockResolvedValueOnce({ data: { pageItems: [fee] } })
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({ data: { pageItems: [] } })

    renderTab()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Waive Membership fee' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Waive Charge' }))

    expect(
      await screen.findByText('The upcoming charges could not be loaded.')
    ).toBeTruthy()
    // a failed load is not the same as a client with no charges
    expect(screen.queryByText('No upcoming charges.')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('No upcoming charges.')).toBeTruthy()
    expect(retrieveAllClientChargesMock).toHaveBeenCalledTimes(3)
  })

  it('hides the previous client’s charges and their buttons while the next client loads', async () => {
    retrieveAllClientChargesMock
      .mockResolvedValueOnce({ data: { pageItems: [fee] } })
      .mockImplementationOnce(() => new Promise(() => {}))

    renderTab()
    expect(
      await screen.findByRole('button', { name: 'Pay Membership fee' })
    ).toBeTruthy()

    fireEvent.click(screen.getByRole('link', { name: 'Switch client' }))

    expect(retrieveAllClientChargesMock).toHaveBeenLastCalledWith(
      2,
      undefined,
      true,
      undefined,
      undefined,
      tenantDefault
    )
    // no pay or waive button can pair client 1's charge with client 2
    expect(screen.queryByText('Membership fee')).toBeNull()
    expect(
      screen.queryByRole('button', { name: 'Pay Membership fee' })
    ).toBeNull()
    expect(screen.queryByText('No upcoming charges.')).toBeNull()
  })

  it('takes a waived charge off at once and keeps the other buttons off until the list reloads', async () => {
    const other = { ...fee, id: 11, name: 'Card fee' }
    let finishReload: (value: unknown) => void = () => {}
    retrieveAllClientChargesMock
      .mockResolvedValueOnce({ data: { pageItems: [fee, other] } })
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            finishReload = resolve
          })
      )

    renderTab()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Waive Membership fee' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Waive Charge' }))

    expect(await screen.findByText('Charge waived successfully.')).toBeTruthy()
    expect(screen.queryByText('Membership fee')).toBeNull()
    const pay = screen.getByRole('button', {
      name: 'Pay Card fee',
    }) as HTMLButtonElement
    const waive = screen.getByRole('button', {
      name: 'Waive Card fee',
    }) as HTMLButtonElement
    expect(pay.disabled).toBe(true)
    expect(waive.disabled).toBe(true)

    finishReload({ data: { pageItems: [other] } })

    await waitFor(() =>
      expect(
        (
          screen.getByRole('button', {
            name: 'Pay Card fee',
          }) as HTMLButtonElement
        ).disabled
      ).toBe(false)
    )
  })

  it('loads the list again after a failed waive, in case Fineract saved it', async () => {
    payOrWaiveClientChargeMock.mockRejectedValue(new Error('timeout'))
    retrieveAllClientChargesMock
      .mockResolvedValueOnce({ data: { pageItems: [fee] } })
      // the waive did reach Fineract
      .mockResolvedValueOnce({ data: { pageItems: [] } })

    renderTab()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Waive Membership fee' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Waive Charge' }))

    expect(await screen.findByText('Failed to waive charge.')).toBeTruthy()
    await waitFor(() =>
      expect(retrieveAllClientChargesMock).toHaveBeenCalledTimes(2)
    )
    expect(await screen.findByText('No upcoming charges.')).toBeTruthy()
  })

  it('does not hold the next client’s waive buttons while a waive for the last client is on its way', async () => {
    payOrWaiveClientChargeMock.mockReturnValue(new Promise(() => {}))
    retrieveAllClientChargesMock
      .mockResolvedValueOnce({ data: { pageItems: [fee] } })
      .mockResolvedValueOnce({
        data: { pageItems: [{ ...fee, id: 20, name: 'Card fee' }] },
      })

    renderTab()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Waive Membership fee' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Waive Charge' }))
    await waitFor(() => expect(payOrWaiveClientChargeMock).toHaveBeenCalled())

    // the open dialog hides the rest of the page from screen readers
    fireEvent.click(
      screen.getByRole('link', { name: 'Switch client', hidden: true })
    )

    const waive = (await screen.findByRole('button', {
      name: 'Waive Card fee',
    })) as HTMLButtonElement
    expect(waive.disabled).toBe(false)
  })
  it('keeps a client’s waive buttons off while its waive is on its way, after a waive on another client', async () => {
    payOrWaiveClientChargeMock.mockReturnValue(new Promise(() => {}))
    retrieveAllClientChargesMock.mockImplementation(async (clientId: number) =>
      clientId === 1
        ? { data: { pageItems: [fee] } }
        : { data: { pageItems: [{ ...fee, id: 20, name: 'Card fee' }] } }
    )

    renderTab()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Waive Membership fee' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Waive Charge' }))
    await waitFor(() =>
      expect(payOrWaiveClientChargeMock).toHaveBeenCalledTimes(1)
    )

    // a waive on the second client while the first one hasn't answered
    fireEvent.click(
      screen.getByRole('link', { name: 'Switch client', hidden: true })
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'Waive Card fee' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Waive Charge' }))
    await waitFor(() =>
      expect(payOrWaiveClientChargeMock).toHaveBeenCalledTimes(2)
    )

    fireEvent.click(
      screen.getByRole('link', { name: 'First client', hidden: true })
    )
    const waive = (await screen.findByRole('button', {
      name: 'Waive Membership fee',
    })) as HTMLButtonElement
    expect(waive.disabled).toBe(true)
  })
  it('does not waive after the user signed in to another tenant in another tab', async () => {
    setTenantId('default')
    renderTab()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Waive Membership fee' })
    )

    // the list on screen came from the first tenant
    setTenantId('other-bank')
    fireEvent.click(screen.getByRole('button', { name: 'Waive Charge' }))

    expect(
      await screen.findByText(/signed in to another tenant or server/)
    ).toBeTruthy()
    expect(payOrWaiveClientChargeMock).not.toHaveBeenCalled()
    localStorage.clear()
  })

  it('keeps a client’s buttons off on return until its charges have loaded again', async () => {
    let finishWaive: () => void = () => {}
    payOrWaiveClientChargeMock.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finishWaive = () => resolve({ data: {} })
        })
    )
    let firstClientLoads = 0
    retrieveAllClientChargesMock.mockImplementation((clientId: number) => {
      // the second client's list, and the first client's reload, take a while
      if (clientId === 2) return new Promise(() => {})
      firstClientLoads += 1
      return firstClientLoads === 1
        ? Promise.resolve({ data: { pageItems: [fee] } })
        : new Promise(() => {})
    })

    renderTab()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Waive Membership fee' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Waive Charge' }))
    await waitFor(() =>
      expect(payOrWaiveClientChargeMock).toHaveBeenCalledTimes(1)
    )

    fireEvent.click(
      screen.getByRole('link', { name: 'Switch client', hidden: true })
    )
    // the first client's waive answers while the second client is open
    await act(async () => {
      finishWaive()
      await new Promise(resolve => setTimeout(resolve, 0))
    })

    fireEvent.click(
      screen.getByRole('link', { name: 'First client', hidden: true })
    )
    await waitFor(() => expect(firstClientLoads).toBe(2))
    const waive = screen.queryByRole('button', {
      name: 'Waive Membership fee',
    }) as HTMLButtonElement | null
    // the old row may stay on screen, but it can't be waived again yet
    expect(waive === null || waive.disabled).toBe(true)
  })
})
