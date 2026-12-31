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
import { AxiosError, type AxiosResponse } from 'axios'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ template: vi.fn(), submit: vi.fn() }))

vi.mock('@/fineract-api', () => ({
  SavingsAccountApi: class {
    template14 = api.template
    submitApplication2 = api.submit
  },
}))
vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))
// A plain select, since the Radix one does not open in jsdom
vi.mock('@/components/custom/select/AppSelect', () => ({
  default: (props: {
    selectLabel: string
    selectValue: string
    selectOnChange: (value: string) => void
    selectOptions: { id: string; name: string }[]
  }) => (
    <select
      aria-label={props.selectLabel}
      value={props.selectValue}
      onChange={e => props.selectOnChange(e.target.value)}
    >
      <option value="" />
      {props.selectOptions.map(option => (
        <option key={option.id} value={option.id}>
          {option.name}
        </option>
      ))}
    </select>
  ),
}))

import CreateSavingsAccount from '../CreateSavingsAccount'

const productTemplate = {
  clientName: 'Asha',
  productOptions: [
    { id: 1, name: 'Savings' },
    { id: 2, name: 'Other' },
  ],
  fieldOfficerOptions: [{ id: 3, displayName: 'Officer' }],
  currency: { code: 'USD', decimalPlaces: 2 },
  nominalAnnualInterestRate: 5,
  interestCompoundingPeriodType: { id: 1 },
  interestPostingPeriodType: { id: 4 },
  interestCalculationType: { id: 1 },
  interestCalculationDaysInYearType: { id: 365 },
  charges: [
    {
      chargeId: 7,
      name: 'Annual Fee',
      amount: 25,
      chargeTimeType: { id: 6, code: 'chargeTimeType.annualFee' },
      feeOnMonthDay: [3, 15],
    },
    {
      chargeId: 8,
      name: 'Monthly Fee',
      amount: 2,
      chargeTimeType: { id: 7, code: 'chargeTimeType.monthlyFee' },
      feeOnMonthDay: [1, 10],
      feeInterval: 2,
    },
  ],
}

const openForm = async () => {
  render(
    <MemoryRouter initialEntries={['/clients/9/savings-accounts/create']}>
      <Link to="/clients/10/savings-accounts/create">other client</Link>
      <Routes>
        <Route
          path="/clients/:id/savings-accounts/create"
          element={<CreateSavingsAccount />}
        />
        <Route path="/clients/:id/general" element={<p>client page</p>} />
      </Routes>
    </MemoryRouter>
  )
  await screen.findByLabelText('application.fields.product*')
}

/** Every step stays mounted, so the open one is found by its position */
const press = async (name: string, step = 0) => {
  await act(async () => {
    fireEvent.click(screen.getAllByRole('button', { name })[step])
  })
}

const pickProduct = async () => {
  fireEvent.change(screen.getByLabelText('application.fields.product*'), {
    target: { value: '1' },
  })
  await screen.findByLabelText('application.fields.nominalAnnualInterestRate*')
}

describe('CreateSavingsAccount', () => {
  beforeEach(() => {
    api.template.mockResolvedValue({ data: productTemplate })
    api.submit.mockResolvedValue({ data: { resourceId: 1 } })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('creates the account with the charges of the product', async () => {
    await openForm()
    await pickProduct()
    await press('Next', 0)
    await press('Next', 1)
    await press('Next', 2)
    expect(screen.getByText(/application\.everyMonths/)).toBeTruthy()
    await press('Submit')

    expect(api.template).toHaveBeenLastCalledWith(9, undefined, 1)
    expect(api.submit.mock.calls[0][0]).toMatchObject({
      clientId: 9,
      productId: 1,
      charges: [
        { chargeId: 7, amount: 25, feeOnMonthDay: '15 March' },
        { chargeId: 8, feeOnMonthDay: '10 January', feeInterval: 2 },
      ],
    })
    expect(await screen.findByText('client page')).toBeTruthy()
  })

  it('does not send the form when the product could not be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await openForm()
    api.template.mockRejectedValueOnce(new Error('offline'))
    fireEvent.change(screen.getByLabelText('application.fields.product*'), {
      target: { value: '1' },
    })
    await waitFor(() =>
      expect(screen.queryByText('application.loadingProduct')).toBeNull()
    )
    await press('Next', 0)
    await press('Next', 1)

    expect(screen.getAllByRole('alert')[0].textContent).toBe(
      'application.errors.productFailed'
    )
    expect(api.submit).not.toHaveBeenCalled()

    // The same product again, without picking another one first
    await press('Try again')
    expect(
      screen.getByLabelText('application.fields.nominalAnnualInterestRate*')
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('ignores a slow answer for a product picked twice', async () => {
    await openForm()
    const answers: ((rate: number) => void)[] = []
    api.template.mockImplementation(
      () =>
        new Promise(resolve =>
          answers.push(rate =>
            resolve({
              data: { ...productTemplate, nominalAnnualInterestRate: rate },
            })
          )
        )
    )
    for (const value of ['1', '2', '1']) {
      fireEvent.change(screen.getByLabelText('application.fields.product*'), {
        target: { value },
      })
    }
    await act(async () => answers[2](7))
    await act(async () => answers[0](1))

    expect(
      screen.getByLabelText<HTMLInputElement>(
        'application.fields.nominalAnnualInterestRate*'
      ).value
    ).toBe('7')
  })

  it('can clear the field officer again', async () => {
    await openForm()
    await pickProduct()
    const officer = screen.getByLabelText<HTMLSelectElement>(
      'application.fields.fieldOfficer'
    )
    fireEvent.change(officer, { target: { value: '3' } })
    expect(officer.value).toBe('3')
    fireEvent.change(officer, { target: { value: 'none' } })
    expect(officer.value).toBe('')
  })

  it('starts again when the page moves to another client', async () => {
    await openForm()
    await pickProduct()
    await act(async () => {
      fireEvent.click(screen.getByText('other client'))
    })
    expect(
      (
        await screen.findByLabelText<HTMLSelectElement>(
          'application.fields.product*'
        )
      ).value
    ).toBe('')
    expect(api.template).toHaveBeenLastCalledWith(10, undefined)
  })

  it('keeps the Details step open until a product is chosen', async () => {
    await openForm()
    await press('Next', 0)

    expect(screen.getAllByRole('alert')[0].textContent).toBe(
      'application.validation.required'
    )
    expect(api.submit).not.toHaveBeenCalled()

    await pickProduct()
    await press('Next', 0)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('cannot add a charge the newly picked product already has', async () => {
    const chargeOptions = [
      { id: 7, name: 'Annual Fee', currency: { code: 'USD' } },
    ]
    api.template.mockResolvedValue({
      data: { ...productTemplate, chargeOptions, charges: [] },
    })
    await openForm()
    await pickProduct()
    const charge = screen.getByLabelText<HTMLSelectElement>(
      'application.fields.charge'
    )
    const add = screen.getByRole<HTMLButtonElement>('button', {
      name: 'application.addCharge',
    })
    fireEvent.change(charge, { target: { value: '7' } })
    expect(add.disabled).toBe(false)

    api.template.mockResolvedValue({
      data: { ...productTemplate, chargeOptions },
    })
    fireEvent.change(screen.getByLabelText('application.fields.product*'), {
      target: { value: '2' },
    })
    await screen.findByText('Monthly Fee')
    expect(charge.value).toBe('')
    expect(add.disabled).toBe(true)
  })

  it('shows why Fineract refused the application', async () => {
    const refusal = 'The Client with id `9` is not active'
    api.submit.mockRejectedValueOnce(
      new AxiosError('Forbidden', undefined, undefined, undefined, {
        status: 403,
        data: { errors: [{ defaultUserMessage: refusal }] },
      } as AxiosResponse)
    )
    await openForm()
    await pickProduct()
    await press('Next', 0)
    await press('Next', 1)
    await press('Next', 2)
    await press('Submit')

    expect(screen.getAllByRole('alert')[0].textContent).toBe(refusal)
    expect(screen.queryByText('client page')).toBeNull()
  })
})
