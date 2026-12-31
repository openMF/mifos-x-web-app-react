/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import {
  createMemoryRouter,
  MemoryRouter,
  Route,
  RouterProvider,
  Routes,
} from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { http } = vi.hoisted(() => ({ http: { get: vi.fn(), put: vi.fn() } }))
vi.mock('@/lib/axios', () => ({ default: http }))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
vi.mock('../../useSavingsActionBreadcrumbs', () => ({
  useSavingsActionBreadcrumbs: () => [],
}))

import { setTenantId } from '@/lib/http-client'

import ModifySavingsApplication from '../ModifySavingsApplication'

const option = { id: 1, value: 'One' }
const terms = {
  nominalAnnualInterestRate: 5,
  interestCompoundingPeriodType: option,
  interestPostingPeriodType: option,
  interestCalculationType: option,
  interestCalculationDaysInYearType: option,
}

const open = async () => {
  render(
    <MemoryRouter initialEntries={['/clients/7/savings-accounts/42/modify']}>
      <Routes>
        <Route
          path="/clients/:clientId/savings-accounts/:accountId/modify"
          element={<ModifySavingsApplication />}
        />
        <Route path="*" element={<p>left</p>} />
      </Routes>
    </MemoryRouter>
  )
  return screen.findByRole('button', { name: 'buttons.submit' })
}

describe('ModifySavingsApplication', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    setTenantId('default')
    http.put.mockResolvedValue({ data: {} })
    http.get.mockImplementation((url: string) =>
      Promise.resolve({
        data: url.endsWith('template')
          ? { ...terms, productOptions: [{ id: 3, name: 'Basic' }] }
          : {
              ...terms,
              id: 42,
              clientId: 7,
              savingsProductId: 3,
              status: { submittedAndPendingApproval: true },
              timeline: { submittedOnDate: [2026, 12, 1] },
            },
      })
    )
  })
  afterEach(cleanup)

  it('saves the application in the tenant it was loaded from', async () => {
    fireEvent.click(await open())
    await screen.findByText('left')
    expect(http.put).toHaveBeenCalledTimes(1)
  })

  it('does not save after another tab signed in to another tenant', async () => {
    const submit = await open()
    setTenantId('other')
    fireEvent.click(submit)

    await screen.findByText('view.targetChanged')
    expect(http.put).not.toHaveBeenCalled()
  })

  it('does not save after another tab signed in to another server', async () => {
    const submit = await open()
    localStorage.setItem('mifosServer', 'https://other.example.org')
    fireEvent.click(submit)

    await screen.findByText('view.targetChanged')
    expect(http.put).not.toHaveBeenCalled()
  })

  it('stays on the warning when the target changes while saving', async () => {
    let saved = (_: unknown) => {}
    http.put.mockReturnValue(new Promise(resolve => (saved = resolve)))
    fireEvent.click(await open())
    expect(http.put).toHaveBeenCalledTimes(1)

    setTenantId('other')
    await act(async () => saved({ data: {} }))
    expect(screen.getByText('view.targetChanged')).toBeTruthy()
    expect(screen.queryByText('left')).toBeNull()
  })

  const openRouter = async () => {
    const router = createMemoryRouter(
      [
        {
          path: '/clients/:clientId/savings-accounts/:accountId/modify',
          element: <ModifySavingsApplication />,
        },
        { path: '*', element: <p>left</p> },
      ],
      { initialEntries: ['/clients/7/savings-accounts/42/modify'] }
    )
    render(<RouterProvider router={router} />)
    await screen.findByRole('button', { name: 'buttons.submit' })
    return router
  }

  it('drops the values of one application when another is opened', async () => {
    const router = await openRouter()
    http.get.mockReturnValue(new Promise(() => {}))
    await act(() => router.navigate('/clients/7/savings-accounts/43/modify'))
    expect(screen.getByText('view.loading')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'buttons.submit' })).toBeNull()
  })

  it('does not leave another application when a save finishes late', async () => {
    let saved = (_: unknown) => {}
    http.put.mockReturnValue(new Promise(resolve => (saved = resolve)))
    const router = await openRouter()
    fireEvent.click(screen.getByRole('button', { name: 'buttons.submit' }))
    await act(() => router.navigate('/clients/7/savings-accounts/43/modify'))
    await act(async () => saved({ data: {} }))
    expect(router.state.location.pathname).toContain('/43/modify')
  })

  it('tells assistive technology which fields are required', async () => {
    await open()
    const required = (name: string) =>
      screen.getByLabelText(name).getAttribute('aria-required')
    expect(required('modify.fields.productId*')).toBe('true')
    expect(required('modify.fields.submittedOnDate*')).toBe('true')
    expect(required('modify.fields.externalId')).toBeNull()
    expect(required('modify.fields.fieldOfficerId')).toBeNull()
  })
})
