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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { retrieveOneByName, getBusinessDates, updateBusinessDate, auth } =
  vi.hoisted(() => ({
    retrieveOneByName: vi.fn(),
    getBusinessDates: vi.fn(),
    updateBusinessDate: vi.fn(),
    auth: { user: { permissions: ['UPDATE_BUSINESS_DATE'] as string[] } },
  }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  GlobalConfigurationApi: class {
    retrieveOneByName = retrieveOneByName
  },
  BusinessDateManagementApi: class {
    getBusinessDates = getBusinessDates
    updateBusinessDate = updateBusinessDate
  },
}))

vi.mock('@/app/hook', () => ({
  useAppSelector: <T,>(select: (state: { auth: typeof auth }) => T) =>
    select({ auth }),
}))

import BusinessDateTab from '../BusinessDateTab'
import { buildBusinessDateRequest, toBusinessDates } from '../business-dates'

const savedDates = [
  { type: 'BUSINESS_DATE', date: [2026, 12, 14] },
  { type: 'COB_DATE', date: [2026, 12, 13] },
]

describe('toBusinessDates', () => {
  it('maps the GET /businessdate list to dates by type', () => {
    expect(toBusinessDates(savedDates)).toEqual({
      BUSINESS_DATE: '2026-12-14',
      COB_DATE: '2026-12-13',
    })
  })

  it('leaves out a date that was never set', () => {
    expect(toBusinessDates([])).toEqual({})
  })
})

describe('buildBusinessDateRequest', () => {
  it('sends the date as yyyy-MM-dd with its type', () => {
    expect(buildBusinessDateRequest('COB_DATE', '2026-12-20')).toEqual({
      type: 'COB_DATE',
      date: '2026-12-20',
      dateFormat: 'yyyy-MM-dd',
      locale: 'en',
    })
  })
})

describe('BusinessDateTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.user.permissions = ['UPDATE_BUSINESS_DATE']
    retrieveOneByName.mockResolvedValue({ data: { enabled: true } })
    getBusinessDates.mockResolvedValue({ data: savedDates })
    updateBusinessDate.mockResolvedValue({ data: {} })
  })

  afterEach(() => {
    cleanup()
  })

  it('explains how to turn business dates on when they are off', async () => {
    retrieveOneByName.mockResolvedValue({ data: { enabled: false } })

    render(<BusinessDateTab />)

    expect(await screen.findByText('businessDateTab.disabled')).toBeTruthy()
    expect(screen.getByText('enable-business-date')).toBeTruthy()
    expect(retrieveOneByName).toHaveBeenCalledWith('enable-business-date')
    expect(getBusinessDates).not.toHaveBeenCalled()
  })

  it('shows the business date and the COB date', async () => {
    render(<BusinessDateTab />)

    const business = await screen.findByTestId(
      'business-date-BUSINESS_DATE-value'
    )
    expect(business.textContent).toMatch(/2026/)
    expect(business.textContent).toMatch(/14/)
    expect(
      screen.getByTestId('business-date-COB_DATE-value').textContent
    ).toMatch(/13/)
  })

  it('shows a date that was never set as not set', async () => {
    getBusinessDates.mockResolvedValue({ data: [] })

    render(<BusinessDateTab />)

    expect(
      (await screen.findByTestId('business-date-BUSINESS_DATE-value'))
        .textContent
    ).toBe('businessDateTab.notSet')
  })

  it('saves a changed COB date and reloads both dates', async () => {
    render(<BusinessDateTab />)
    await screen.findByTestId('business-date-COB_DATE-value')

    const editButtons = screen.getAllByRole('button', {
      name: 'businessDateTab.edit',
    })
    fireEvent.click(editButtons[1])

    const input = screen.getByLabelText('businessDateTab.cobDate')
    expect((input as HTMLInputElement).value).toBe('2026-12-13')
    const submit = screen.getByRole('button', { name: /submit/i })
    // Nothing changed yet
    expect((submit as HTMLButtonElement).disabled).toBe(true)

    fireEvent.change(input, { target: { value: '2026-12-20' } })
    fireEvent.click(submit)

    await waitFor(() =>
      expect(updateBusinessDate).toHaveBeenCalledWith({
        type: 'COB_DATE',
        date: '2026-12-20',
        dateFormat: 'yyyy-MM-dd',
        locale: 'en',
      })
    )
    await waitFor(() => expect(getBusinessDates).toHaveBeenCalledTimes(2))
  })

  it("shows Fineract's message when the save is refused", async () => {
    updateBusinessDate.mockRejectedValue({
      response: {
        data: {
          errors: [
            {
              defaultUserMessage: 'Business date functionality is not enabled',
            },
          ],
        },
      },
    })
    render(<BusinessDateTab />)
    await screen.findByTestId('business-date-BUSINESS_DATE-value')

    fireEvent.click(
      screen.getAllByRole('button', { name: 'businessDateTab.edit' })[0]
    )
    fireEvent.change(screen.getByLabelText('businessDateTab.businessDate'), {
      target: { value: '2026-12-15' },
    })
    fireEvent.click(screen.getByRole('button', { name: /submit/i }))

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Business date functionality is not enabled'
    )
  })

  it('offers no edit to a user without UPDATE_BUSINESS_DATE', async () => {
    auth.user.permissions = ['READ_BUSINESS_DATE']

    render(<BusinessDateTab />)
    await screen.findByTestId('business-date-BUSINESS_DATE-value')

    expect(
      screen.queryByRole('button', { name: 'businessDateTab.edit' })
    ).toBeNull()
  })
})
