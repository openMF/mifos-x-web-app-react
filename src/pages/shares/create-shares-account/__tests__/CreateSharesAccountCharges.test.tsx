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
  within,
} from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  template7: vi.fn(),
  createAccount: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ShareAccountApi: class {
    template7 = api.template7
    createAccount = api.createAccount
  },
  ClientApi: class {
    retrieveAssociatedAccounts = vi.fn().mockResolvedValue({ data: {} })
  },
}))

// The Radix select does not open in jsdom, so use a plain one
vi.mock('@/components/custom/select/AppSelect', () => ({
  default: ({
    selectLabel,
    selectValue,
    selectOnChange,
    selectOptions,
  }: {
    selectLabel: string
    selectValue: string
    selectOnChange: (value: string) => void
    selectOptions: { id: number | string; name: string }[]
  }) => (
    <select
      aria-label={selectLabel}
      value={selectValue}
      onChange={e => selectOnChange(e.target.value)}
    >
      <option value="">Select</option>
      {selectOptions.map(option => (
        <option key={option.id} value={option.id}>
          {option.name}
        </option>
      ))}
    </select>
  ),
}))

import CreateSharesAccount from '../CreateSharesAccount'

const usd = { code: 'USD' }
const activation = { value: 'Share Account Activate' }
const flat = { value: 'Flat' }

const activationFee = {
  name: 'Activation Fee',
  amount: 25,
  currency: usd,
  chargeTimeType: activation,
  chargeCalculationType: flat,
}
const purchaseFee = { ...activationFee, name: 'Purchase Fee', amount: 5 }

const products = {
  clientName: 'Asha',
  productOptions: [
    { id: 1, name: 'Member Shares' },
    { id: 2, name: 'Staff Shares' },
  ],
}

/** The product's own charge has its own id, next to the id of the charge */
const memberShares = {
  currency: usd,
  charges: [{ ...activationFee, id: 90, chargeId: 7 }],
  chargeOptions: [
    { ...activationFee, id: 7 },
    { ...purchaseFee, id: 8 },
    { ...purchaseFee, id: 9, name: 'Euro Fee', currency: { code: 'EUR' } },
  ],
}
const staffShares = { ...memberShares, charges: [] }

const renderPage = async () => {
  render(
    <MemoryRouter initialEntries={['/clients/1/shares-accounts/create']}>
      <Routes>
        <Route
          path="/clients/:id/shares-accounts/create"
          element={<CreateSharesAccount />}
        />
        <Route path="/clients/:id/general" element={<p>Client page</p>} />
      </Routes>
    </MemoryRouter>
  )
  await screen.findByLabelText('Product Name*')
}

const pickProduct = (id: number) =>
  fireEvent.change(screen.getByLabelText('Product Name*'), {
    target: { value: String(id) },
  })

const openStep = (title: string) =>
  fireEvent.click(
    screen.getByRole('button', { name: new RegExp(`: ?${title}$`) })
  )

const goToPreview = () => {
  openStep('TERMS')
  openStep('CHARGES')
  openStep('PREVIEW')
}

const submit = () => {
  goToPreview()
  fireEvent.click(screen.getAllByRole('button', { name: 'Submit' })[0])
}

const sentCharges = () => api.createAccount.mock.calls[0][1].charges

describe('CreateSharesAccount charges', () => {
  beforeEach(() => {
    api.createAccount.mockReset().mockResolvedValue({ data: {} })
    api.template7
      .mockReset()
      .mockImplementation(
        async (_type: string, _client: number, productId?: number) => ({
          data:
            productId === undefined
              ? products
              : productId === 1
                ? memberShares
                : staffShares,
        })
      )
  })

  afterEach(cleanup)

  it("sends the product's charges with the account", async () => {
    await renderPage()
    pickProduct(1)
    await screen.findByLabelText('Amount Activation Fee')
    submit()

    await screen.findByText('Client page')
    expect(api.template7).toHaveBeenLastCalledWith('share', 1, 1)
    expect(sentCharges()).toEqual([{ chargeId: 7, amount: 25 }])
  })

  it('sends the charges the user added, changed and removed', async () => {
    await renderPage()
    pickProduct(1)
    fireEvent.click(
      await screen.findByRole('button', { name: 'Delete Activation Fee' })
    )
    const select = screen.getByLabelText('Charge')
    expect(
      within(select)
        .getAllByRole('option')
        .map(option => option.textContent)
    ).toEqual(['Select', 'Activation Fee', 'Purchase Fee'])
    fireEvent.change(select, { target: { value: '8' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add Charge' }))
    fireEvent.change(screen.getByLabelText('Amount Purchase Fee'), {
      target: { value: '7.5' },
    })
    submit()

    await screen.findByText('Client page')
    expect(sentCharges()).toEqual([{ chargeId: 8, amount: 7.5 }])
  })

  it('ignores a late answer for a product picked again', async () => {
    let answerFirst: (value: unknown) => void = () => {}
    api.template7
      .mockResolvedValueOnce({ data: products })
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            answerFirst = resolve
          })
      )
    await renderPage()
    pickProduct(1)
    pickProduct(2)
    pickProduct(1)
    fireEvent.click(
      await screen.findByRole('button', { name: 'Delete Activation Fee' })
    )
    await act(async () => answerFirst({ data: memberShares }))
    submit()

    await screen.findByText('Client page')
    expect(sentCharges()).toEqual([])
  })

  it('does not go on until the data of the product is loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    api.template7
      .mockResolvedValueOnce({ data: products })
      .mockRejectedValueOnce(new Error('Network Error'))
    await renderPage()
    pickProduct(1)
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Could not load the selected product.'
    )
    goToPreview()
    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByLabelText('Amount Activation Fee')
    submit()

    await screen.findByText('Client page')
    expect(sentCharges()).toEqual([{ chargeId: 7, amount: 25 }])
  })

  it.each(['', '0', '-5'])(
    'does not go on with a charge amount of "%s"',
    async amount => {
      await renderPage()
      pickProduct(1)
      fireEvent.change(await screen.findByLabelText('Amount Activation Fee'), {
        target: { value: amount },
      })
      goToPreview()

      expect(screen.getAllByRole('alert')[0].textContent).toBe(
        'Enter an amount for the charge Activation Fee.'
      )
      expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull()
    }
  )

  it('does not go on without a product', async () => {
    await renderPage()
    goToPreview()

    expect(screen.getAllByRole('alert')[0].textContent).toBe(
      'Product is required.'
    )
    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull()
  })

  it('previews the exact amount that is submitted', async () => {
    await renderPage()
    pickProduct(1)
    fireEvent.change(await screen.findByLabelText('Amount Activation Fee'), {
      target: { value: '1.2345' },
    })
    goToPreview()

    // Only the last step has a Submit button
    expect(screen.getAllByRole('button', { name: 'Submit' })).not.toEqual([])
    expect(screen.getByRole('region', { name: 'Charges' }).textContent).toBe(
      'ChargesActivation Fee:1.2345 · Flat · Share Account Activate'
    )
  })
})
