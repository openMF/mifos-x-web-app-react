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
import i18next from 'i18next'
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import clientsLocale from '@/locales/en-US/clients.json'

const {
  retrieveClientChargeMock,
  payOrWaiveClientChargeMock,
  currentBusinessDateMock,
} = vi.hoisted(() => ({
  retrieveClientChargeMock: vi.fn(),
  payOrWaiveClientChargeMock: vi.fn(),
  currentBusinessDateMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ClientChargesApi: class {
    retrieveClientCharge = retrieveClientChargeMock
    payOrWaiveClientCharge = payOrWaiveClientChargeMock
  },
}))

vi.mock('@/lib/business-date', () => ({
  currentBusinessDate: currentBusinessDateMock,
}))

import PayClientCharge from '../PayClientCharge'

const charge = {
  id: 10,
  clientId: 720,
  name: 'Membership fee',
  amount: 12,
  amountPaid: 5,
  amountWaived: 0,
  amountOutstanding: 7,
  isPaid: false,
  isWaived: false,
  currency: { code: 'USD' },
}

function GeneralTab() {
  const location = useLocation()
  const state = location.state as { successMessage?: string } | null
  return <h1>General tab: {state?.successMessage}</h1>
}

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/clients/720/charges/10/pay']}>
      <Routes>
        <Route
          path="/clients/:clientId/charges/:chargeId/pay"
          element={<PayClientCharge />}
        />
        <Route path="/clients/:clientId/general" element={<GeneralTab />} />
      </Routes>
    </MemoryRouter>
  )

const amountInput = () =>
  screen.getByLabelText('Amount*', { exact: false }) as HTMLInputElement
const dateInput = () =>
  screen.getByLabelText('Transaction Date*', {
    exact: false,
  }) as HTMLInputElement
const submitButton = () =>
  screen.getByRole('button', { name: 'Submit' }) as HTMLButtonElement

let goTo: (path: string) => void = () => {}
function Jump() {
  const navigate = useNavigate()
  goTo = navigate
  return null
}

const renderWithJump = () =>
  render(
    <MemoryRouter initialEntries={['/clients/720/charges/10/pay']}>
      <Jump />
      <Routes>
        <Route
          path="/clients/:clientId/charges/:chargeId/pay"
          element={<PayClientCharge />}
        />
        <Route path="/clients/:clientId/general" element={<GeneralTab />} />
      </Routes>
    </MemoryRouter>
  )

function deferred<T>() {
  let resolve: (value: T) => void = () => {}
  let reject: (reason: unknown) => void = () => {}
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const checkAgainButton = () =>
  screen.queryByRole('button', { name: 'Check again' })

describe('PayClientCharge', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'clients')) {
      i18next.addResourceBundle('en-US', 'clients', clientsLocale)
    }
    vi.clearAllMocks()
    retrieveClientChargeMock.mockResolvedValue({ data: charge })
    payOrWaiveClientChargeMock.mockResolvedValue({ data: {} })
    currentBusinessDateMock.mockResolvedValue('2026-12-19')
  })

  afterEach(() => {
    cleanup()
  })

  it('starts with the outstanding amount and the business date', async () => {
    renderPage()

    await waitFor(() => expect(amountInput().value).toBe('7'))
    await waitFor(() => expect(dateInput().value).toBe('2026-12-19'))
    expect(dateInput().max).toBe('2026-12-19')
    expect(retrieveClientChargeMock).toHaveBeenCalledWith(720, 10)
  })

  it('sends paycharge with the amount and date, then returns to the client', async () => {
    renderPage()
    await waitFor(() => expect(dateInput().value).toBe('2026-12-19'))

    fireEvent.change(amountInput(), { target: { value: '3.5' } })
    fireEvent.click(submitButton())

    await waitFor(() =>
      expect(payOrWaiveClientChargeMock).toHaveBeenCalledWith(
        720,
        10,
        {
          amount: 3.5,
          transactionDate: '2026-12-19',
          dateFormat: 'yyyy-MM-dd',
          locale: 'en',
        },
        'paycharge'
      )
    )
    expect(
      await screen.findByRole('heading', {
        name: 'General tab: Charge paid successfully.',
      })
    ).toBeTruthy()
  })

  it('does not send more than is outstanding', async () => {
    renderPage()
    await waitFor(() => expect(dateInput().value).toBe('2026-12-19'))

    fireEvent.change(amountInput(), { target: { value: '8' } })

    expect(
      screen.getByText('Amount can’t be more than the outstanding 7.')
    ).toBeTruthy()
    expect(submitButton().disabled).toBe(true)
    fireEvent.click(submitButton())
    expect(payOrWaiveClientChargeMock).not.toHaveBeenCalled()
  })

  it('does not allow a date after the business date', async () => {
    renderPage()
    await waitFor(() => expect(dateInput().value).toBe('2026-12-19'))

    fireEvent.change(dateInput(), { target: { value: '2026-12-20' } })

    expect(
      screen.getByText('Transaction date can’t be after the business date.')
    ).toBeTruthy()
    expect(submitButton().disabled).toBe(true)
  })

  it('shows the error Fineract sends and stays on the page', async () => {
    payOrWaiveClientChargeMock.mockRejectedValue({
      response: {
        data: {
          errors: [{ defaultUserMessage: 'Payment date is not allowed.' }],
        },
      },
    })
    renderPage()
    await waitFor(() => expect(dateInput().value).toBe('2026-12-19'))

    fireEvent.click(submitButton())

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Pay Charge' })).toBeTruthy()
  })

  it('cannot pay a charge that is already paid', async () => {
    retrieveClientChargeMock.mockResolvedValue({
      data: { ...charge, isPaid: true, amountPaid: 12, amountOutstanding: 0 },
    })
    renderPage()

    expect(
      await screen.findByText(
        'This charge is already paid or waived, so it can’t be paid.'
      )
    ).toBeTruthy()
    expect(submitButton().disabled).toBe(true)
  })

  it('cannot be sent until the business date has been read', async () => {
    let answer: (date: string) => void = () => {}
    currentBusinessDateMock.mockReturnValue(
      new Promise<string>(resolve => {
        answer = resolve
      })
    )
    renderPage()
    await waitFor(() => expect(amountInput().value).toBe('7'))

    // the user picks a date before the latest allowed date is known
    fireEvent.change(dateInput(), { target: { value: '2026-12-18' } })
    expect(submitButton().disabled).toBe(true)

    answer('2026-12-19')
    await waitFor(() => expect(submitButton().disabled).toBe(false))
    expect(dateInput().value).toBe('2026-12-18')
  })

  it('pays the charge that is on screen after the address changes', async () => {
    let goTo: (path: string) => void = () => {}
    function Jump() {
      const navigate = useNavigate()
      goTo = navigate
      return null
    }
    let answer: (value: unknown) => void = () => {}
    retrieveClientChargeMock.mockImplementation((_client, id: number) =>
      id === 10
        ? Promise.resolve({ data: charge })
        : new Promise(resolve => {
            answer = resolve
          })
    )
    render(
      <MemoryRouter initialEntries={['/clients/720/charges/10/pay']}>
        <Jump />
        <Routes>
          <Route
            path="/clients/:clientId/charges/:chargeId/pay"
            element={<PayClientCharge />}
          />
        </Routes>
      </MemoryRouter>
    )
    await waitFor(() => expect(dateInput().value).toBe('2026-12-19'))

    // another charge's pay page opens while the first form is on screen
    goTo('/clients/720/charges/11/pay')

    // the first charge's form is gone until the second charge has loaded
    await waitFor(() => expect(screen.queryByLabelText(/Amount/)).toBeNull())

    answer({ data: { ...charge, id: 11, amountOutstanding: 4 } })
    await waitFor(() => expect(amountInput().value).toBe('4'))
    await waitFor(() => expect(submitButton().disabled).toBe(false))
    fireEvent.click(submitButton())

    await waitFor(() =>
      expect(payOrWaiveClientChargeMock).toHaveBeenCalledWith(
        720,
        11,
        expect.objectContaining({ amount: 4 }),
        'paycharge'
      )
    )
  })

  it('does not move the user back to the client if they left while the payment was on its way', async () => {
    let goTo: (path: string) => void = () => {}
    function Jump() {
      const navigate = useNavigate()
      goTo = navigate
      return null
    }
    let finishPayment: (value: unknown) => void = () => {}
    payOrWaiveClientChargeMock.mockReturnValue(
      new Promise(resolve => {
        finishPayment = resolve
      })
    )
    render(
      <MemoryRouter initialEntries={['/clients/720/charges/10/pay']}>
        <Jump />
        <Routes>
          <Route
            path="/clients/:clientId/charges/:chargeId/pay"
            element={<PayClientCharge />}
          />
          <Route path="/clients/:clientId/general" element={<GeneralTab />} />
          <Route path="/clients" element={<h1>Clients list</h1>} />
        </Routes>
      </MemoryRouter>
    )
    await waitFor(() => expect(submitButton().disabled).toBe(false))
    fireEvent.click(submitButton())
    await waitFor(() => expect(payOrWaiveClientChargeMock).toHaveBeenCalled())

    // the user follows a breadcrumb before Fineract answers
    goTo('/clients')
    expect(
      await screen.findByRole('heading', { name: 'Clients list' })
    ).toBeTruthy()

    finishPayment({ data: {} })
    await new Promise(resolve => setTimeout(resolve, 0))

    expect(screen.getByRole('heading', { name: 'Clients list' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: /General tab/ })).toBeNull()
  })

  it('reads the charge again after a failed payment and warns when it changed', async () => {
    payOrWaiveClientChargeMock.mockRejectedValue(new Error('timeout'))
    retrieveClientChargeMock
      .mockResolvedValueOnce({ data: charge })
      // the payment did reach Fineract: 3 of the 7 is now paid
      .mockResolvedValueOnce({
        data: { ...charge, amountPaid: 8, amountOutstanding: 4 },
      })
    renderPage()
    await waitFor(() => expect(submitButton().disabled).toBe(false))

    fireEvent.change(amountInput(), { target: { value: '3' } })
    fireEvent.click(submitButton())

    expect(
      await screen.findByText(
        'The charge changed in Fineract, so the payment may have been saved. Check the amounts before you try again.'
      )
    ).toBeTruthy()
    expect(retrieveClientChargeMock).toHaveBeenCalledTimes(2)
    expect(amountInput().value).toBe('4')
  })

  it('keeps Fineract’s error when the charge did not change', async () => {
    payOrWaiveClientChargeMock.mockRejectedValue({
      response: {
        data: {
          errors: [{ defaultUserMessage: 'Payment date is not allowed.' }],
        },
      },
    })
    renderPage()
    await waitFor(() => expect(submitButton().disabled).toBe(false))

    fireEvent.click(submitButton())

    expect(await screen.findByText('Payment date is not allowed.')).toBeTruthy()
    expect(retrieveClientChargeMock).toHaveBeenCalledTimes(2)
    expect(amountInput().value).toBe('7')
  })

  it('blocks paying again when the charge cannot be read after a failed payment', async () => {
    payOrWaiveClientChargeMock.mockRejectedValue(new Error('timeout'))
    retrieveClientChargeMock
      .mockResolvedValueOnce({ data: charge })
      .mockRejectedValueOnce(new Error('offline'))
      // "Check again": Fineract shows nothing was paid
      .mockResolvedValueOnce({ data: charge })
    renderPage()
    await waitFor(() => expect(submitButton().disabled).toBe(false))

    fireEvent.click(submitButton())

    expect(
      await screen.findByText(
        /the charge couldn’t be read again to see whether Fineract saved it/
      )
    ).toBeTruthy()
    expect(submitButton().disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Check again' }))

    expect(
      await screen.findByText(
        'The charge hasn’t changed in Fineract, so the payment wasn’t saved. You can try again.'
      )
    ).toBeTruthy()
    await waitFor(() => expect(submitButton().disabled).toBe(false))
    expect(payOrWaiveClientChargeMock).toHaveBeenCalledTimes(1)
  })

  it('says when today is used because the business date could not be read', async () => {
    currentBusinessDateMock.mockRejectedValue(new Error('no permission'))
    renderPage()
    await waitFor(() => expect(submitButton().disabled).toBe(false))

    expect(
      screen.getByText(/The business date couldn’t be read, so today/)
    ).toBeTruthy()
    fireEvent.change(dateInput(), { target: { value: '2999-01-01' } })
    expect(
      screen.getByText('Transaction date can’t be after today.')
    ).toBeTruthy()
    expect(
      screen.queryByText('Transaction date can’t be after the business date.')
    ).toBeNull()
  })

  it('does not hold the next charge’s buttons while a payment for another charge is on its way', async () => {
    let goTo: (path: string) => void = () => {}
    function Jump() {
      const navigate = useNavigate()
      goTo = navigate
      return null
    }
    payOrWaiveClientChargeMock.mockReturnValue(new Promise(() => {}))
    retrieveClientChargeMock.mockImplementation((_client, id: number) =>
      Promise.resolve({
        data: id === 10 ? charge : { ...charge, id: 11, amountOutstanding: 4 },
      })
    )
    render(
      <MemoryRouter initialEntries={['/clients/720/charges/10/pay']}>
        <Jump />
        <Routes>
          <Route
            path="/clients/:clientId/charges/:chargeId/pay"
            element={<PayClientCharge />}
          />
        </Routes>
      </MemoryRouter>
    )
    await waitFor(() => expect(submitButton().disabled).toBe(false))
    fireEvent.click(submitButton())
    expect(
      await screen.findByRole('button', { name: 'Loading...' })
    ).toBeTruthy()

    // the first payment never answers; the user opens another charge
    goTo('/clients/720/charges/11/pay')

    await waitFor(() => expect(amountInput().value).toBe('4'))
    await waitFor(() => expect(submitButton().disabled).toBe(false))
    expect(
      (screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  })
  it('keeps Check again on screen when the user edits the amount or date', async () => {
    payOrWaiveClientChargeMock.mockRejectedValue(new Error('timeout'))
    retrieveClientChargeMock
      .mockResolvedValueOnce({ data: charge })
      .mockRejectedValueOnce(new Error('offline'))
    renderPage()
    await waitFor(() => expect(submitButton().disabled).toBe(false))
    fireEvent.click(submitButton())
    await waitFor(() => expect(checkAgainButton()).toBeTruthy())

    fireEvent.change(amountInput(), { target: { value: '2' } })
    fireEvent.change(dateInput(), { target: { value: '2026-12-18' } })

    expect(checkAgainButton()).toBeTruthy()
    expect(
      screen.getByText(
        /the charge couldn’t be read again to see whether Fineract saved it/
      )
    ).toBeTruthy()
    expect(submitButton().disabled).toBe(true)
  })

  it('does not hold the next charge’s Submit while a re-read for another charge is on its way', async () => {
    const reread = deferred<{ data: typeof charge }>()
    payOrWaiveClientChargeMock.mockRejectedValue(new Error('timeout'))
    let calls = 0
    retrieveClientChargeMock.mockImplementation((_client, id: number) => {
      if (id === 11)
        return Promise.resolve({
          data: { ...charge, id: 11, amountOutstanding: 4 },
        })
      calls += 1
      return calls === 1 ? Promise.resolve({ data: charge }) : reread.promise
    })
    renderWithJump()
    await waitFor(() => expect(submitButton().disabled).toBe(false))
    fireEvent.click(submitButton())
    await waitFor(() => expect(calls).toBe(2))

    // the re-read of charge 10 never answers; the user opens charge 11
    goTo('/clients/720/charges/11/pay')

    await waitFor(() => expect(amountInput().value).toBe('4'))
    await waitFor(() => expect(submitButton().disabled).toBe(false))
  })

  it('lets the user pay again once the charge has been read afresh on a new visit', async () => {
    payOrWaiveClientChargeMock.mockRejectedValue(new Error('timeout'))
    let calls = 0
    retrieveClientChargeMock.mockImplementation((_client, id: number) => {
      if (id === 11)
        return Promise.resolve({
          data: { ...charge, id: 11, amountOutstanding: 4 },
        })
      calls += 1
      return calls === 2
        ? Promise.reject(new Error('offline'))
        : Promise.resolve({ data: charge })
    })
    renderWithJump()
    await waitFor(() => expect(submitButton().disabled).toBe(false))
    fireEvent.click(submitButton())
    await waitFor(() => expect(checkAgainButton()).toBeTruthy())

    goTo('/clients/720/charges/11/pay')
    await waitFor(() => expect(amountInput().value).toBe('4'))
    goTo('/clients/720/charges/10/pay')

    // charge 10 was just read from Fineract, so its figures are known
    await waitFor(() => expect(amountInput().value).toBe('7'))
    await waitFor(() => expect(submitButton().disabled).toBe(false))
    expect(checkAgainButton()).toBeNull()
  })

  it('keeps the newest figures when a payment left behind answers after the user comes back', async () => {
    const payment = deferred<unknown>()
    payOrWaiveClientChargeMock.mockReturnValue(payment.promise)
    const returnLoad = deferred<{ data: typeof charge }>()
    let calls = 0
    retrieveClientChargeMock.mockImplementation((_client, id: number) => {
      if (id === 11)
        return Promise.resolve({
          data: { ...charge, id: 11, amountOutstanding: 4 },
        })
      calls += 1
      if (calls === 1) return Promise.resolve({ data: charge })
      // the load on coming back: read before Fineract saved the payment
      if (calls === 2) return returnLoad.promise
      // the re-read after the payment failed: 3 of the 7 was paid
      return Promise.resolve({
        data: { ...charge, amountPaid: 8, amountOutstanding: 4 },
      })
    })
    renderWithJump()
    await waitFor(() => expect(submitButton().disabled).toBe(false))
    fireEvent.change(amountInput(), { target: { value: '3' } })
    fireEvent.click(submitButton())
    expect(
      await screen.findByRole('button', { name: 'Loading...' })
    ).toBeTruthy()

    goTo('/clients/720/charges/11/pay')
    await waitFor(() => expect(amountInput().value).toBe('4'))
    goTo('/clients/720/charges/10/pay')
    await waitFor(() => expect(calls).toBe(2))

    payment.reject(new Error('timeout'))
    expect(
      await screen.findByText(
        'The charge changed in Fineract, so the payment may have been saved. Check the amounts before you try again.'
      )
    ).toBeTruthy()

    // the older load answers last and must not bring back the old figures
    returnLoad.resolve({ data: charge })
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(screen.getByText('Membership fee: 4 USD outstanding.')).toBeTruthy()
    expect(amountInput().value).toBe('4')
    expect(
      screen.getByText(
        'The charge changed in Fineract, so the payment may have been saved. Check the amounts before you try again.'
      )
    ).toBeTruthy()
    expect(payOrWaiveClientChargeMock).toHaveBeenCalledTimes(1)
  })
})
