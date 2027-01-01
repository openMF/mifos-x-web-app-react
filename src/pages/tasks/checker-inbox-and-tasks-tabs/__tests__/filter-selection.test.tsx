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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { BatchRequest } from '@/fineract-api'
import loansLocale from '@/locales/en-US/loans.json'

const { handleBatchRequests, people } = vi.hoisted(() => ({
  handleBatchRequests: vi.fn(),
  people: [
    { id: 101, name: 'Asha' },
    { id: 102, name: 'Ravi' },
  ],
}))

vi.mock('@/fineract-api', () => {
  const loans = () =>
    people.map(({ id, name }) => ({
      id,
      clientName: name,
      clientOfficeId: 1,
    }))
  return {
    Configuration: class {},
    LoansApi: class {
      retrieveAll27 = async () => ({ data: { pageItems: loans() } })
    },
    OfficesApi: class {
      retrieveOffices = async () => ({ data: [{ id: 1, name: 'Head Office' }] })
    },
    ClientApi: class {
      retrieveAll21 = async () => ({
        data: {
          pageItems: people.map(({ id, name }) => ({ id, displayName: name })),
        },
      })
    },
    RescheduleLoansApi: class {
      retrieveAllRescheduleRequest = async () => ({
        data: [...loans(), { id: 103 }],
      })
    },
    BatchAPIApi: class {
      handleBatchRequests = handleBatchRequests
    },
  }
})
vi.mock('@/lib/business-date', () => ({
  businessDateInputValue: async () => '2026-12-26',
}))

import ClientApproval from '../client-approval/ClientApproval'
import LoanApproval from '../loan-approval/LoanApproval'
import LoanDisbursal from '../loan-disbursal/LoanDisbursal'
import RescheduleLoan from '../reschedule-loan/RescheduleLoan'

const cases = [
  {
    tab: 'Loan Approval',
    Tab: LoanApproval,
    action: 'Approve',
    visibleRequest: 'loans/102?command=approve',
  },
  {
    tab: 'Client Approval',
    Tab: ClientApproval,
    action: 'Approve',
    visibleRequest: 'clients/102?command=activate',
  },
  {
    tab: 'Loan Disbursal',
    Tab: LoanDisbursal,
    action: 'Disburse',
    visibleRequest: 'loans/102?command=disburse',
  },
  {
    tab: 'Reschedule Loan',
    Tab: RescheduleLoan,
    action: 'Approve',
    visibleRequest: 'rescheduleloans/102?command=approve',
  },
  {
    tab: 'Reschedule Loan',
    Tab: RescheduleLoan,
    action: 'Reject',
    visibleRequest: 'rescheduleloans/102?command=reject',
  },
]

const checkbox = (name: string) =>
  within(screen.getByRole('row', { name: new RegExp(name) })).getByRole(
    'checkbox'
  )

const tick = async (name: string) => {
  await screen.findByRole('row', { name: new RegExp(name) })
  fireEvent.click(checkbox(name))
}

const filterBy = (name: string) =>
  fireEvent.change(screen.getByPlaceholderText(/^Filter by/), {
    target: { value: name },
  })

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name })

describe.each(cases)(
  '$tab: $action with a filter',
  ({ Tab, action, visibleRequest }) => {
    beforeEach(() => {
      i18next.addResourceBundle('en-US', 'loans', loansLocale)
      handleBatchRequests.mockReset().mockResolvedValue({
        data: [{ requestId: 1, statusCode: 200 }],
      })
    })

    afterEach(() => {
      cleanup()
    })

    const renderTab = () =>
      render(
        <MemoryRouter>
          <Tab />
        </MemoryRouter>
      )

    it('is not offered when the filter hides the only ticked row', async () => {
      renderTab()
      await tick('Asha')
      expect(button(action).disabled).toBe(false)

      filterBy('Ravi')

      expect(screen.queryByText('Asha')).toBeNull()
      expect(button(action).disabled).toBe(true)
    })

    it('keeps a hidden row unticked after the filter is cleared', async () => {
      renderTab()
      await tick('Asha')

      filterBy('Ravi')
      filterBy('')

      expect(checkbox('Asha').getAttribute('aria-checked')).toBe('false')
    })

    it('ignores spaces around the filter text', async () => {
      renderTab()
      await tick('Asha')

      filterBy(' asha ')

      expect(checkbox('Asha').getAttribute('aria-checked')).toBe('true')
      expect(button(action).disabled).toBe(false)
    })

    it('leaves out a ticked row that the filter hides', async () => {
      renderTab()
      await tick('Asha')
      await tick('Ravi')

      filterBy('Ravi')
      fireEvent.click(button(action))
      const dialog = await screen.findByRole('alertdialog')
      fireEvent.click(within(dialog).getByRole('button', { name: action }))

      await waitFor(() => expect(handleBatchRequests).toHaveBeenCalledOnce())
      const requests = handleBatchRequests.mock.calls[0][0] as BatchRequest[]
      expect(requests.map(request => request.relativeUrl)).toEqual([
        visibleRequest,
      ])
    })
  }
)

// Reschedule Loan is left out: it does not reload when the language changes.
describe.each(cases.filter(({ Tab }) => Tab !== RescheduleLoan))(
  '$tab: $action after a reload',
  ({ Tab, action }) => {
    beforeEach(() => {
      i18next.addResourceBundle('en-US', 'loans', loansLocale)
      i18next.addResourceBundle('fr-FR', 'loans', loansLocale)
    })

    afterEach(async () => {
      cleanup()
      people[0].name = 'Asha'
      await i18next.changeLanguage('en-US')
    })

    it('unticks a row whose new client name does not match the filter', async () => {
      render(
        <MemoryRouter>
          <Tab />
        </MemoryRouter>
      )
      await tick('Asha')
      filterBy('a')

      people[0].name = 'Priti'
      await act(async () => {
        await i18next.changeLanguage('fr-FR')
      })

      await screen.findByRole('row', { name: /Ravi/ })
      expect(screen.queryByText('Priti')).toBeNull()
      expect(button(action).disabled).toBe(true)
    })
  }
)

describe('Reschedule Loan without a filter', () => {
  afterEach(() => {
    cleanup()
  })

  it('lists a request that has no client name', async () => {
    render(<RescheduleLoan />)

    expect(await screen.findByRole('row', { name: /Unnamed/ })).toBeTruthy()
  })
})
