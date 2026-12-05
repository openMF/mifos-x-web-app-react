/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, render, screen, waitFor } from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import loansLocale from '@/locales/en-US/loans.json'
import commonLocale from '@/locales/en-US/common.json'

const { retrieveApprovalTemplateMock, stateTransitionsMock } = vi.hoisted(
  () => ({
    retrieveApprovalTemplateMock: vi.fn(),
    stateTransitionsMock: vi.fn(),
  })
)

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  LoansApi: class {
    retrieveApprovalTemplate = retrieveApprovalTemplateMock
    stateTransitions = stateTransitionsMock
  },
}))

import AssignLoanOfficer from '../AssignLoanOfficer'

describe('AssignLoanOfficer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    i18next.addResourceBundle('en', 'loans', loansLocale, true, true)
    i18next.addResourceBundle('en', 'common', commonLocale, true, true)
  })

  afterEach(() => {
    cleanup()
  })

  it('disables the officer selector while loading and when template loading fails', async () => {
    retrieveApprovalTemplateMock.mockRejectedValueOnce(
      new Error('Network error')
    )

    render(
      <MemoryRouter
        initialEntries={[
          '/clients/5/loans-accounts/101/actions/AssignLoanOfficer',
        ]}
      >
        <Routes>
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/AssignLoanOfficer"
            element={<AssignLoanOfficer />}
          />
        </Routes>
      </MemoryRouter>
    )

    const combobox = screen.getByRole('combobox')
    expect(combobox).toHaveProperty('disabled', true)

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy()
    })

    expect(screen.getByRole('combobox')).toHaveProperty('disabled', true)
  })

  it('enables the officer selector after template loads successfully', async () => {
    retrieveApprovalTemplateMock.mockResolvedValueOnce({
      data: {
        loanOfficerOptions: [{ id: 1, displayName: 'Ananya Verma' }],
      },
    })

    render(
      <MemoryRouter
        initialEntries={[
          '/clients/5/loans-accounts/101/actions/AssignLoanOfficer',
        ]}
      >
        <Routes>
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/AssignLoanOfficer"
            element={<AssignLoanOfficer />}
          />
        </Routes>
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByRole('combobox')).toHaveProperty('disabled', false)
    })
  })
})
