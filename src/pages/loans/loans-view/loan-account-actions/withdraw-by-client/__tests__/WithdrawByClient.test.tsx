/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { stateTransitionsMock } = vi.hoisted(() => ({
  stateTransitionsMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  DataTablesApi: class {},
  LoansApi: class {
    stateTransitions = stateTransitionsMock
  },
  GlobalConfigurationApi: class {
    retrieveOneByName = vi.fn().mockResolvedValue({ data: { enabled: true } })
  },
  BusinessDateManagementApi: class {
    getBusinessDate = vi
      .fn()
      .mockResolvedValue({ data: { date: [2026, 11, 30] } })
  },
}))

import WithdrawByClient from '../WithdrawByClient'

const loanPage = '/groups/1/loans-accounts/133/general'

const renderPage = () =>
  render(
    <MemoryRouter
      initialEntries={[
        loanPage,
        '/groups/1/loans-accounts/133/actions/WithdrawnByClient',
      ]}
      initialIndex={1}
    >
      <Routes>
        <Route path={loanPage} element={<div>Loan page</div>} />
        <Route
          path="/groups/:groupId/loans-accounts/:loanId/actions/WithdrawnByClient"
          element={<WithdrawByClient />}
        />
      </Routes>
    </MemoryRouter>
  )

describe('WithdrawByClient', () => {
  afterEach(() => {
    cleanup()
    stateTransitionsMock.mockReset()
  })

  it('sends the withdrawnByApplicant command and goes back to the loan', async () => {
    stateTransitionsMock.mockResolvedValue({ data: {} })
    renderPage()

    // the date starts as the business date
    await screen.findByDisplayValue('2026-11-30')
    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: 'Client changed his mind' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(await screen.findByText('Loan page')).toBeTruthy()
    expect(stateTransitionsMock).toHaveBeenCalledWith(
      133,
      {
        locale: 'en',
        dateFormat: 'yyyy-MM-dd',
        withdrawnOnDate: '2026-11-30',
        note: 'Client changed his mind',
      },
      'withdrawnByApplicant'
    )
  })

  it('shows the error from Fineract and stays on the form', async () => {
    stateTransitionsMock.mockRejectedValue({
      response: {
        data: {
          errors: [
            {
              defaultUserMessage:
                'The date cannot be before the submitted date.',
            },
          ],
        },
      },
    })
    renderPage()

    await screen.findByDisplayValue('2026-11-30')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(
      await screen.findByText('The date cannot be before the submitted date.')
    ).toBeTruthy()
    expect(screen.queryByText('Loan page')).toBeNull()
  })
})
