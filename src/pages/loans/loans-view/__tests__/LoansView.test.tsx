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
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  retrieveLoan: vi.fn(),
  executeLoanTransaction: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  LoansApi: class {
    retrieveLoan = api.retrieveLoan
  },
  LoanTransactionsApi: class {
    executeLoanTransaction = api.executeLoanTransaction
  },
}))
vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({ can: () => true }),
}))
vi.mock('@/components/datatables/useEntityDatatables', () => ({
  useEntityDatatables: () => [],
}))

import LoansView from '../LoansView'

const ACTIVE = { id: 300, active: true }
const disbursement = { type: { disbursement: true } }

/** Goes to another loan in the same view, as browser Back would */
const OtherLoan = () => {
  const navigate = useNavigate()
  return (
    <button onClick={() => navigate('/groups/1/loans-accounts/2/general')}>
      other loan
    </button>
  )
}

/** Opens the loan's actions menu and returns the entries at its top level */
const openMenu = async (loan: Record<string, unknown>) => {
  api.retrieveLoan.mockResolvedValue({ data: { id: 1, ...loan } })
  render(
    <MemoryRouter initialEntries={['/groups/1/loans-accounts/1/general']}>
      <OtherLoan />
      <Routes>
        <Route
          path="/groups/:groupId/loans-accounts/:loanId/*"
          element={<LoansView />}
        />
      </Routes>
    </MemoryRouter>
  )
  await waitFor(() => expect(api.retrieveLoan).toHaveBeenCalled())
  const trigger = await screen.findByRole('button', { name: '' })
  await waitFor(() => expect(screen.queryByText(/No actions/)).toBeNull())
  fireEvent.keyDown(trigger, { key: 'Enter' })
  return screen.getAllByRole('menuitem').map(item => item.textContent)
}

describe('LoansView actions menu', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('offers Undo Charge-Off in place of Charge-Off on a charged-off loan', async () => {
    const items = await openMenu({ status: ACTIVE, chargedOff: true })

    expect(items).toContain('Undo Charge-Off')
    expect(items).not.toContain('Charge-Off')
  })

  it('offers the undo once a re-age or re-amortization stands', async () => {
    const items = await openMenu({
      status: ACTIVE,
      transactions: [
        disbursement,
        { type: { reAge: true } },
        { type: { reAmortize: true } },
      ],
    })

    expect(items).toEqual(
      expect.arrayContaining(['Undo Re-Age', 'Undo Re-Amortize'])
    )
    expect(items).not.toContain('Re-Age')
    expect(items).not.toContain('Re-Amortize')
  })

  it('offers Re-Age again once the re-age was undone', async () => {
    const items = await openMenu({
      status: ACTIVE,
      transactions: [
        disbursement,
        { type: { reAge: true }, manuallyReversed: true },
      ],
    })

    expect(items).toContain('Re-Age')
    expect(items).not.toContain('Undo Re-Age')
  })

  it('offers Add Interest Pause only when the loan recalculates interest', async () => {
    expect(await openMenu({ status: ACTIVE })).not.toContain(
      'Add Interest Pause'
    )
    cleanup()

    expect(
      await openMenu({ status: ACTIVE, isInterestRecalculationEnabled: true })
    ).toContain('Add Interest Pause')
  })

  it('offers the next tranche and Undo Last Disbursal on a tranche loan', async () => {
    const items = await openMenu({
      status: ACTIVE,
      multiDisburseLoan: true,
      transactions: [disbursement, disbursement],
    })

    expect(items).toEqual(
      expect.arrayContaining(['Disburse', 'Undo Last Disbursal'])
    )
  })

  it('does not offer Undo Last Disbursal with a single tranche out', async () => {
    const items = await openMenu({
      status: ACTIVE,
      multiDisburseLoan: true,
      transactions: [disbursement, { ...disbursement, manuallyReversed: true }],
    })

    expect(items).toContain('Disburse')
    expect(items).not.toContain('Undo Last Disbursal')
  })

  it('offers another tranche on a repaid tranche loan', async () => {
    const items = await openMenu({
      status: { id: 600, closedObligationsMet: true, closed: true },
      multiDisburseLoan: true,
    })

    expect(items).toContain('Disburse')
  })

  it('undoes the charge-off after asking, then reads the loan again', async () => {
    api.executeLoanTransaction.mockResolvedValue({ data: {} })
    await openMenu({ status: ACTIVE, chargedOff: true })

    fireEvent.click(screen.getByRole('menuitem', { name: 'Undo Charge-Off' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))

    await waitFor(() =>
      expect(api.executeLoanTransaction).toHaveBeenCalledWith(
        1,
        {},
        'undo-charge-off'
      )
    )
    await waitFor(() => expect(api.retrieveLoan).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('drops the undo when another loan opens in the same view', async () => {
    await openMenu({ status: ACTIVE, chargedOff: true })
    fireEvent.click(screen.getByRole('menuitem', { name: 'Undo Charge-Off' }))
    await screen.findByRole('alertdialog')

    fireEvent.click(screen.getByText('other loan'))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(api.executeLoanTransaction).not.toHaveBeenCalled()
  })

  it('gives the focus back to the actions menu when the dialog closes', async () => {
    await openMenu({ status: ACTIVE, chargedOff: true })
    fireEvent.click(screen.getByRole('menuitem', { name: 'Undo Charge-Off' }))

    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))

    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: '' })
      )
    )
  })

  it('keeps the dialog open with the reason Fineract gives', async () => {
    api.executeLoanTransaction.mockRejectedValue({
      response: {
        data: {
          errors: [{ defaultUserMessage: 'Loan: 1 is not charged-off' }],
        },
      },
    })
    await openMenu({ status: ACTIVE, chargedOff: true })

    fireEvent.click(screen.getByRole('menuitem', { name: 'Undo Charge-Off' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))

    expect(await screen.findByText('Loan: 1 is not charged-off')).toBeTruthy()
    expect(screen.getByRole('alertdialog')).toBeTruthy()
    expect(api.retrieveLoan).toHaveBeenCalledTimes(1)
  })
})
