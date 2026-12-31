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
  Route,
  Routes,
  useNavigate,
  type NavigateFunction,
} from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setTenantId } from '@/lib/http-client'
import clientsLocale from '@/locales/en-US/clients.json'

// what each request is sent with, so it goes to the tenant the page read from
const tenantDefault = {
  headers: { 'Fineract-Platform-TenantId': 'default' },
}

const {
  retrieveClientChargeMock,
  payOrWaiveClientChargeMock,
  deleteClientChargeMock,
  undoClientTransactionMock,
  deniedPermissions,
} = vi.hoisted(() => ({
  retrieveClientChargeMock: vi.fn(),
  payOrWaiveClientChargeMock: vi.fn(),
  deleteClientChargeMock: vi.fn(),
  undoClientTransactionMock: vi.fn(),
  deniedPermissions: new Set<string>(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ClientChargesApi: class {
    retrieveClientCharge = retrieveClientChargeMock
    payOrWaiveClientCharge = payOrWaiveClientChargeMock
    deleteClientCharge = deleteClientChargeMock
  },
  ClientTransactionApi: class {
    undoClientTransaction = undoClientTransactionMock
  },
}))

vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({
    can: (code?: string) => !code || !deniedPermissions.has(code),
  }),
}))

import ViewCharge from '../ViewCharge'

function RouteHarness({
  onNavigateReady,
}: {
  onNavigateReady: (nav: NavigateFunction) => void
}) {
  const navigate = useNavigate()
  onNavigateReady(navigate)
  return (
    <Routes>
      <Route
        path="/clients/:clientId/charges/:chargeId"
        element={<ViewCharge />}
      />
    </Routes>
  )
}

describe('ViewCharge route-change guard', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'clients')) {
      i18next.addResourceBundle('en-US', 'clients', clientsLocale)
    }
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('ignores delayed waive completion and refresh after navigating to another charge', async () => {
    let resolveWaive: () => void = () => {}
    payOrWaiveClientChargeMock.mockImplementation(
      () =>
        new Promise<void>(resolve => {
          resolveWaive = resolve
        })
    )

    retrieveClientChargeMock.mockImplementation(
      async (_clientId: number, chargeId: number) => ({
        data:
          chargeId === 4
            ? {
                id: 4,
                name: 'Charge A',
                amount: 100,
                amountPaid: 0,
                amountWaived: 0,
                amountOutstanding: 100,
                isPaid: false,
                isWaived: false,
              }
            : {
                id: 5,
                name: 'Charge B',
                amount: 50,
                amountPaid: 0,
                amountWaived: 0,
                amountOutstanding: 50,
                isPaid: false,
                isWaived: false,
              },
      })
    )

    let navigateTo: NavigateFunction = () => {}
    render(
      <MemoryRouter initialEntries={['/clients/1/charges/4']}>
        <RouteHarness
          onNavigateReady={nav => {
            navigateTo = nav
          }}
        />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getAllByText('Charge A').length).toBeGreaterThan(0)
    })

    // Open waive dialog for Charge A and start the delayed waive request
    fireEvent.click(screen.getByRole('button', { name: 'Waive Charge' }))
    const dialogActions = screen.getAllByRole('button', {
      name: 'Waive Charge',
    })
    fireEvent.click(dialogActions[dialogActions.length - 1])

    expect(payOrWaiveClientChargeMock).toHaveBeenCalledWith(
      1,
      4,
      {},
      'waive',
      tenantDefault
    )

    // Navigate to Charge B before Charge A's waive resolves
    act(() => {
      navigateTo('/clients/1/charges/5')
    })

    await waitFor(() => {
      expect(screen.getAllByText('Charge B').length).toBeGreaterThan(0)
    })

    const callsBeforeWaiveResolves = retrieveClientChargeMock.mock.calls.length

    // Resolve Charge A's delayed waiver
    await act(async () => {
      resolveWaive()
      await Promise.resolve()
    })

    // Charge B must stay rendered with enabled buttons and no stale refresh for Charge A
    expect(retrieveClientChargeMock).toHaveBeenCalledTimes(
      callsBeforeWaiveResolves
    )
    expect(screen.getAllByText('Charge B').length).toBeGreaterThan(0)
    expect(screen.queryByText('Charge waived successfully.')).toBeNull()
    expect(
      (screen.getByRole('button', { name: 'Pay' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
    expect(
      (
        screen.getByRole('button', {
          name: 'Waive Charge',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false)
    expect(
      (screen.getByRole('button', { name: 'Delete' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  })
})

describe('ViewCharge undo transaction', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'clients')) {
      i18next.addResourceBundle('en-US', 'clients', clientsLocale)
    }
    vi.clearAllMocks()
    deniedPermissions.clear()
  })

  afterEach(() => {
    cleanup()
  })

  const chargeWithTransactions = (reversed: boolean) => ({
    data: {
      id: 10,
      name: 'Membership fee',
      amount: 12,
      amountPaid: reversed ? 0 : 5,
      amountWaived: 0,
      amountOutstanding: reversed ? 12 : 7,
      isPaid: false,
      isWaived: false,
      clientTransactionDatas: [
        {
          id: 31,
          officeName: 'Head Office',
          type: {
            code: 'clientTransactionType.payCharge',
            value: 'Pay Charge',
          },
          date: [2026, 12, 18],
          amount: 5,
          reversed,
        },
      ],
    },
  })

  const renderCharge = () =>
    render(
      <MemoryRouter initialEntries={['/clients/720/charges/10']}>
        <Routes>
          <Route
            path="/clients/:clientId/charges/:chargeId"
            element={<ViewCharge />}
          />
        </Routes>
      </MemoryRouter>
    )

  it('undoes a transaction after confirming, then reloads the charge', async () => {
    retrieveClientChargeMock
      .mockResolvedValueOnce(chargeWithTransactions(false))
      .mockResolvedValueOnce(chargeWithTransactions(true))
    undoClientTransactionMock.mockResolvedValue({ data: {} })

    renderCharge()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Undo transaction 31' })
    )
    expect(undoClientTransactionMock).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

    await waitFor(() =>
      expect(undoClientTransactionMock).toHaveBeenCalledWith(
        720,
        31,
        'undo',
        tenantDefault
      )
    )
    expect(
      await screen.findByText('Transaction undone successfully.')
    ).toBeTruthy()
    expect(retrieveClientChargeMock).toHaveBeenCalledTimes(2)
    // the transaction is now reversed, so it can't be undone again
    expect(
      screen.queryByRole('button', { name: 'Undo transaction 31' })
    ).toBeNull()
  })

  it('shows an error when the undo fails', async () => {
    retrieveClientChargeMock.mockResolvedValue(chargeWithTransactions(false))
    undoClientTransactionMock.mockRejectedValue(new Error('refused'))

    renderCharge()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Undo transaction 31' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

    expect(
      await screen.findByText('Failed to undo the transaction.')
    ).toBeTruthy()
  })

  it('reads the charge again after a failed undo, in case Fineract saved it', async () => {
    retrieveClientChargeMock
      .mockResolvedValueOnce(chargeWithTransactions(false))
      // the undo did reach Fineract, only its answer was lost
      .mockResolvedValueOnce(chargeWithTransactions(true))
    undoClientTransactionMock.mockRejectedValue(new Error('timeout'))

    renderCharge()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Undo transaction 31' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

    expect(
      await screen.findByText('Failed to undo the transaction.')
    ).toBeTruthy()
    await waitFor(() =>
      expect(retrieveClientChargeMock).toHaveBeenCalledTimes(2)
    )
    // what Fineract shows now: already reversed, so no second undo
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Undo transaction 31' })
      ).toBeNull()
    )
  })

  it('reads the charge again after a failed waive', async () => {
    retrieveClientChargeMock.mockResolvedValue(chargeWithTransactions(false))
    payOrWaiveClientChargeMock.mockRejectedValue(new Error('timeout'))

    renderCharge()
    fireEvent.click(await screen.findByRole('button', { name: /Waive/ }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: /Waive/ }))

    expect(await screen.findByText('Failed to waive charge.')).toBeTruthy()
    await waitFor(() =>
      expect(retrieveClientChargeMock).toHaveBeenCalledTimes(2)
    )
  })
  it('says when the undo was sent for a checker’s approval', async () => {
    retrieveClientChargeMock.mockResolvedValue(chargeWithTransactions(false))
    undoClientTransactionMock.mockResolvedValue({
      data: { commandId: 61, rollbackTransaction: true },
    })

    renderCharge()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Undo transaction 31' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

    expect(
      await screen.findByText(/The undo was sent for approval/)
    ).toBeTruthy()
    expect(screen.queryByText('Transaction undone successfully.')).toBeNull()
  })

  it('says when the waive was sent for a checker’s approval', async () => {
    retrieveClientChargeMock.mockResolvedValue(chargeWithTransactions(false))
    payOrWaiveClientChargeMock.mockResolvedValue({
      data: { commandId: 62, rollbackTransaction: true },
    })

    renderCharge()
    fireEvent.click(await screen.findByRole('button', { name: /Waive/ }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: /Waive/ }))

    expect(
      await screen.findByText(/The waive was sent for approval/)
    ).toBeTruthy()
    expect(screen.queryByText('Charge waived successfully.')).toBeNull()
  })

  it('does not say the change was saved when the undo failed and the charge can’t be read', async () => {
    retrieveClientChargeMock
      .mockResolvedValueOnce(chargeWithTransactions(false))
      .mockRejectedValueOnce(new Error('offline'))
    undoClientTransactionMock.mockRejectedValue(new Error('timeout'))

    renderCharge()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Undo transaction 31' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

    expect(
      await screen.findByText(/it isn’t clear whether the change was saved/)
    ).toBeTruthy()
    expect(screen.queryByText(/The change was saved/)).toBeNull()
  })

  it('offers Undo only to users who may undo client transactions', async () => {
    deniedPermissions.add('UNDOTRANSACTION_CLIENT')
    retrieveClientChargeMock.mockResolvedValue(chargeWithTransactions(false))

    renderCharge()

    expect(await screen.findByText('Pay Charge')).toBeTruthy()
    await waitFor(() =>
      expect(screen.queryAllByText('Membership fee').length).toBeGreaterThan(0)
    )
    expect(
      screen.queryByRole('button', { name: 'Undo transaction 31' })
    ).toBeNull()
  })
  it('does not let an undo from an earlier visit close a newer undo dialog', async () => {
    let finishUndo: () => void = () => {}
    undoClientTransactionMock.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finishUndo = () => resolve({ data: {} })
        })
    )
    retrieveClientChargeMock.mockImplementation(
      async (_client: number, chargeId: number) =>
        chargeId === 10
          ? chargeWithTransactions(false)
          : { data: { id: 11, name: 'Card fee', amount: 5 } }
    )
    let navigateTo: NavigateFunction = () => {}
    render(
      <MemoryRouter initialEntries={['/clients/720/charges/10']}>
        <RouteHarness
          onNavigateReady={nav => {
            navigateTo = nav
          }}
        />
      </MemoryRouter>
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'Undo transaction 31' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() =>
      expect(undoClientTransactionMock).toHaveBeenCalledTimes(1)
    )

    // to another charge and back while the undo hasn't answered
    act(() => navigateTo('/clients/720/charges/11'))
    await waitFor(() =>
      expect(screen.getAllByText('Card fee').length).toBeGreaterThan(0)
    )
    act(() => navigateTo('/clients/720/charges/10'))
    fireEvent.click(
      await screen.findByRole('button', { name: 'Undo transaction 31' })
    )
    expect(await screen.findByRole('alertdialog')).toBeTruthy()

    // the first undo answers now: the dialog opened since then stays open
    await act(async () => {
      finishUndo()
      await new Promise(resolve => setTimeout(resolve, 0))
    })
    expect(screen.getByRole('alertdialog')).toBeTruthy()
  })
  it('reads the charge again when an undo from an earlier visit answers after coming back', async () => {
    let finishUndo: () => void = () => {}
    undoClientTransactionMock.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finishUndo = () => resolve({ data: {} })
        })
    )
    let reversed = false
    retrieveClientChargeMock.mockImplementation(
      async (_client: number, chargeId: number) =>
        chargeId === 10
          ? chargeWithTransactions(reversed)
          : { data: { id: 11, name: 'Card fee', amount: 5 } }
    )
    let navigateTo: NavigateFunction = () => {}
    render(
      <MemoryRouter initialEntries={['/clients/720/charges/10']}>
        <RouteHarness
          onNavigateReady={nav => {
            navigateTo = nav
          }}
        />
      </MemoryRouter>
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'Undo transaction 31' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() =>
      expect(undoClientTransactionMock).toHaveBeenCalledTimes(1)
    )

    act(() => navigateTo('/clients/720/charges/11'))
    await waitFor(() =>
      expect(screen.getAllByText('Card fee').length).toBeGreaterThan(0)
    )
    act(() => navigateTo('/clients/720/charges/10'))
    // read before Fineract saved the undo
    expect(
      await screen.findByRole('button', { name: 'Undo transaction 31' })
    ).toBeTruthy()

    // Fineract saves the undo and answers the page that was left
    reversed = true
    await act(async () => {
      finishUndo()
      await new Promise(resolve => setTimeout(resolve, 0))
    })

    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Undo transaction 31' })
      ).toBeNull()
    )
  })
  it('does not undo after the user signed in to another tenant in another tab', async () => {
    setTenantId('default')
    retrieveClientChargeMock.mockResolvedValue(chargeWithTransactions(false))
    renderCharge()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Undo transaction 31' })
    )

    setTenantId('other-bank')
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

    expect(
      await screen.findByText(/signed in to another tenant or server/)
    ).toBeTruthy()
    expect(undoClientTransactionMock).not.toHaveBeenCalled()
    localStorage.clear()
  })

  it('does not waive after the user signed in to another tenant in another tab', async () => {
    setTenantId('default')
    retrieveClientChargeMock.mockResolvedValue(chargeWithTransactions(false))
    renderCharge()
    fireEvent.click(await screen.findByRole('button', { name: /Waive/ }))
    const dialog = await screen.findByRole('alertdialog')

    setTenantId('other-bank')
    fireEvent.click(within(dialog).getByRole('button', { name: /Waive/ }))

    expect(
      await screen.findByText(/signed in to another tenant or server/)
    ).toBeTruthy()
    expect(payOrWaiveClientChargeMock).not.toHaveBeenCalled()
    localStorage.clear()
  })

  it('does not show a charge read from another tenant after an undo answers', async () => {
    setTenantId('default')
    let finishUndo: () => void = () => {}
    undoClientTransactionMock.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finishUndo = () => resolve({ data: {} })
        })
    )
    retrieveClientChargeMock.mockResolvedValue(chargeWithTransactions(false))
    renderCharge()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Undo transaction 31' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() =>
      expect(undoClientTransactionMock).toHaveBeenCalledTimes(1)
    )

    // another tab signs in to another tenant before the undo answers
    setTenantId('other-bank')
    await act(async () => {
      finishUndo()
      await new Promise(resolve => setTimeout(resolve, 0))
    })

    expect(
      await screen.findByText(/signed in to another tenant or server/)
    ).toBeTruthy()
    // no read went to the other tenant, and its charge isn't shown
    expect(retrieveClientChargeMock).toHaveBeenCalledTimes(1)
    expect(
      screen.queryByRole('button', { name: 'Undo transaction 31' })
    ).toBeNull()
    localStorage.clear()
  })

  it('sends nothing when the address has an id that isn’t plain digits', async () => {
    render(
      <MemoryRouter initialEntries={['/clients/720/charges/1e1']}>
        <Routes>
          <Route
            path="/clients/:clientId/charges/:chargeId"
            element={<ViewCharge />}
          />
        </Routes>
      </MemoryRouter>
    )
    expect(
      await screen.findByText(/isn’t written in plain digits/)
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Waive Charge/ })).toBeNull()
    expect(retrieveClientChargeMock).not.toHaveBeenCalled()
  })
})
