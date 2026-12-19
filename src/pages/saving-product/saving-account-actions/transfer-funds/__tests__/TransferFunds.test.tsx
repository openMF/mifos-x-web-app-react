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
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getTenantId } from '@/lib/http-client'

const { templateMock, createMock } = vi.hoisted(() => ({
  templateMock: vi.fn(),
  createMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  AccountTransfersApi: class {
    template5 = templateMock
    create4 = createMock
  },
  GlobalConfigurationApi: class {
    retrieveOneByName = vi.fn().mockResolvedValue({ data: { enabled: true } })
  },
  BusinessDateManagementApi: class {
    getBusinessDate = vi
      .fn()
      .mockResolvedValue({ data: { date: [2026, 12, 4] } })
  },
}))

// a plain select, so the test can pick an option
vi.mock('@/components/custom/select/AppSelect', () => ({
  default: ({
    selectLabel,
    selectValue,
    selectOnChange,
    selectOptions,
    disabled,
  }: {
    selectLabel: string
    selectValue: string
    selectOnChange: (value: string) => void
    selectOptions: { id: number | string; name: string }[]
    disabled?: boolean
  }) => (
    <select
      aria-label={selectLabel}
      value={selectValue}
      disabled={disabled}
      onChange={e => selectOnChange(e.target.value)}
    >
      <option value="">Select</option>
      {selectOptions.map(opt => (
        <option key={opt.id} value={String(opt.id)}>
          {opt.name}
        </option>
      ))}
    </select>
  ),
}))

import TransferFunds from '../TransferFunds'

const accountPage = '/groups/720/savings-accounts/225/general'

// Gives back what Fineract gives for the choices made so far
const fakeTemplate = (...args: (number | undefined)[]) => {
  const [, , , , toOfficeId, toClientId, , toAccountType] = args
  return Promise.resolve({
    data: {
      fromClient: { id: 720, displayName: 'GSoC Check A', officeId: 1 },
      fromAccount: { accountNo: '000225', productName: 'Saving usd' },
      currency: { code: 'USD' },
      toOfficeOptions: [
        { id: 1, name: 'Head Office' },
        { id: 2, name: 'Branch Office' },
      ],
      toAccountTypeOptions: [
        { id: 1, value: 'Loan Account' },
        { id: 2, value: 'Savings Account' },
      ],
      toClientOptions:
        toOfficeId === 1
          ? [
              { id: 1, displayName: 'Ana Silva' },
              { id: 679, displayName: 'GSoC Check accounts' },
            ]
          : toOfficeId === 2
            ? [{ id: 5, displayName: 'GSoC Check branch' }]
            : undefined,
      toAccountOptions:
        toClientId && toAccountType
          ? [{ id: 216, accountNo: '000216', productName: 'Saving usd' }]
          : undefined,
    },
  })
}

const renderPage = (owner = 'groups') =>
  render(
    <MemoryRouter
      initialEntries={[
        `/${owner}/720/savings-accounts/225/actions/TransferFunds`,
      ]}
    >
      {/* a test only link, like the breadcrumbs, to leave the page */}
      <Link to="/home">Leave page</Link>
      <Routes>
        <Route path="/home" element={<div>Home page</div>} />
        <Route path={accountPage} element={<div>Savings account page</div>} />
        <Route
          path="/clients/720/savings-accounts/225/general"
          element={<div>Client savings account page</div>}
        />
        <Route
          path="/groups/:groupId/savings-accounts/:accountId/actions/TransferFunds"
          element={<TransferFunds />}
        />
        <Route
          path="/clients/:groupId/savings-accounts/:accountId/actions/TransferFunds"
          element={<TransferFunds />}
        />
      </Routes>
    </MemoryRouter>
  )

// picks office, client, account type and account, then types the amount
const fillForm = async (fromAccount = 'Saving usd - 000225') => {
  await screen.findByText(fromAccount)
  fireEvent.change(screen.getByLabelText('Office*'), {
    target: { value: '1' },
  })
  const clientInput = screen.getByLabelText('Client*')
  await vi.waitFor(() => expect(clientInput).toHaveProperty('disabled', false))
  fireEvent.change(clientInput, { target: { value: 'gsoc' } })
  fireEvent.click(await screen.findByText('GSoC Check accounts'))
  fireEvent.change(screen.getByLabelText('Account Type*'), {
    target: { value: '2' },
  })
  await screen.findByText('Saving usd - 000216')
  fireEvent.change(screen.getByLabelText('Account*'), {
    target: { value: '216' },
  })
  fireEvent.change(screen.getByLabelText('Transfer Amount*'), {
    target: { value: '5' },
  })
  fireEvent.change(screen.getByLabelText('Description*'), {
    target: { value: 'Rent share' },
  })
}

describe('TransferFunds', () => {
  beforeEach(() => {
    templateMock.mockImplementation(fakeTemplate)
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    localStorage.removeItem('mifosTenant')
    vi.unstubAllGlobals()
  })

  it('shows the account the money goes out from', async () => {
    renderPage()

    expect(await screen.findByText('Saving usd - 000225')).toBeTruthy()
    // the client name shows in the form and in the breadcrumbs
    expect(screen.getAllByText('GSoC Check A')).toHaveLength(2)
    expect(templateMock).toHaveBeenCalledWith(
      undefined,
      undefined,
      225,
      2,
      undefined,
      undefined,
      undefined,
      undefined,
      { headers: { 'Fineract-Platform-TenantId': getTenantId() } }
    )
  })

  it('sends the transfer and goes back to the savings account', async () => {
    createMock.mockResolvedValue({ data: { resourceId: 1 } })
    renderPage()

    await fillForm()
    await screen.findByDisplayValue('2026-12-04')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(await screen.findByText('Savings account page')).toBeTruthy()
    expect(createMock).toHaveBeenCalledWith(
      {
        fromOfficeId: 1,
        fromClientId: 720,
        fromAccountType: 2,
        fromAccountId: 225,
        toOfficeId: 1,
        toClientId: 679,
        toAccountType: 2,
        toAccountId: 216,
        transferDate: '2026-12-04',
        transferAmount: 5,
        transferDescription: 'Rent share',
        locale: 'en',
        dateFormat: 'yyyy-MM-dd',
      },
      {
        headers: {
          'Fineract-Platform-TenantId': getTenantId(),
          'Idempotency-Key': expect.any(String),
        },
      }
    )
  })

  it('keeps Submit disabled until the account to send to is picked', async () => {
    renderPage()

    await screen.findByText('Saving usd - 000225')
    fireEvent.change(screen.getByLabelText('Transfer Amount*'), {
      target: { value: '5' },
    })
    fireEvent.change(screen.getByLabelText('Description*'), {
      target: { value: 'Rent share' },
    })

    const submit = screen.getByRole('button', { name: 'Submit' })
    expect(submit).toHaveProperty('disabled', true)
  })

  it('clears the client when another office is picked', async () => {
    renderPage()

    await fillForm()
    fireEvent.change(screen.getByLabelText('Office*'), {
      target: { value: '2' },
    })

    expect(screen.getByLabelText('Client*')).toHaveProperty('value', '')
    expect(screen.getByRole('button', { name: 'Submit' })).toHaveProperty(
      'disabled',
      true
    )
    // only the clients of the new office are offered
    fireEvent.change(screen.getByLabelText('Client*'), {
      target: { value: 'gsoc' },
    })
    expect(await screen.findByText('GSoC Check branch')).toBeTruthy()
    expect(screen.queryByText('GSoC Check accounts')).toBeNull()
  })

  it('does not offer clients of the old office while the new office loads', async () => {
    renderPage()

    await fillForm()
    // the new office never answers
    templateMock.mockImplementation(() => new Promise(() => {}))
    fireEvent.change(screen.getByLabelText('Office*'), {
      target: { value: '2' },
    })
    fireEvent.change(screen.getByLabelText('Client*'), {
      target: { value: 'gsoc' },
    })

    expect(screen.queryByText('GSoC Check accounts')).toBeNull()
  })

  it('does not offer savings accounts after switching to loans', async () => {
    renderPage()

    await fillForm()
    // the loan list never answers
    templateMock.mockImplementation(() => new Promise(() => {}))
    fireEvent.change(screen.getByLabelText('Account Type*'), {
      target: { value: '1' },
    })

    expect(screen.queryByText('Saving usd - 000216')).toBeNull()
    expect(screen.getByRole('button', { name: 'Submit' })).toHaveProperty(
      'disabled',
      true
    )
  })

  it('goes back to the client savings account on Cancel', async () => {
    renderPage('clients')

    await screen.findByText('Saving usd - 000225')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(await screen.findByText('Client savings account page')).toBeTruthy()
  })

  it('shows the error from Fineract and stays on the form', async () => {
    createMock.mockRejectedValue({
      response: {
        data: {
          errors: [
            {
              defaultUserMessage:
                'Insufficient account balance on account 000225.',
            },
          ],
        },
      },
    })
    renderPage()

    await fillForm()
    await screen.findByDisplayValue('2026-12-04')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(
      await screen.findByText('Insufficient account balance on account 000225.')
    ).toBeTruthy()
    expect(screen.queryByText('Savings account page')).toBeNull()
  })

  it('lets the officer retry when the details do not load', async () => {
    templateMock.mockRejectedValueOnce(new Error('Network error'))
    renderPage()

    await screen.findByText('Could not load the transfer details.')
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('Saving usd - 000225')).toBeTruthy()
    expect(
      screen.queryByText('Could not load the transfer details.')
    ).toBeNull()
  })

  it('sends the same key again for the same transfer and a new key after a change', async () => {
    // no answer came back, so the officer sends it again
    createMock.mockRejectedValue(new Error('Network error'))
    renderPage()

    await fillForm()
    await screen.findByDisplayValue('2026-12-04')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await screen.findByText('Transfer failed. Please try again.')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(2))

    fireEvent.change(screen.getByLabelText('Transfer Amount*'), {
      target: { value: '6' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(3))

    const keys = createMock.mock.calls.map(
      call => call[1].headers['Idempotency-Key']
    )
    expect(keys[1]).toBe(keys[0])
    expect(keys[2]).not.toBe(keys[0])
  })

  it('makes a new key after Fineract refuses the transfer', async () => {
    createMock.mockRejectedValue({
      response: {
        status: 403,
        data: { errors: [{ defaultUserMessage: 'Insufficient balance.' }] },
      },
    })
    renderPage()

    await fillForm()
    await screen.findByDisplayValue('2026-12-04')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await screen.findByText('Insufficient balance.')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(2))

    const keys = createMock.mock.calls.map(
      call => call[1].headers['Idempotency-Key']
    )
    expect(keys[1]).not.toBe(keys[0])
  })

  it('still sends a key on plain http, where randomUUID is missing', async () => {
    vi.stubGlobal('crypto', {})
    createMock.mockResolvedValue({ data: { resourceId: 1 } })
    renderPage()

    await fillForm()
    await screen.findByDisplayValue('2026-12-04')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await screen.findByText('Savings account page')
    expect(createMock.mock.calls[0][1].headers['Idempotency-Key']).toMatch(
      /^transfer-/
    )
  })

  it('does not go back to the account if the officer already left the page', async () => {
    let finishTransfer: () => void = () => {}
    createMock.mockImplementation(
      () => new Promise<void>(resolve => (finishTransfer = resolve))
    )
    renderPage()

    await fillForm()
    await screen.findByDisplayValue('2026-12-04')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    fireEvent.click(screen.getByText('Leave page'))
    await screen.findByText('Home page')
    finishTransfer()

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1))
    expect(screen.getByText('Home page')).toBeTruthy()
    expect(screen.queryByText('Savings account page')).toBeNull()
  })

  it('does not send the transfer after a sign in to another tenant', async () => {
    renderPage()

    await fillForm()
    await screen.findByDisplayValue('2026-12-04')
    // another tab signed in to another tenant
    localStorage.setItem('mifosTenant', 'tenant2')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(
      await screen.findByText(
        'You signed in to another tenant in another tab. Please open this page again.'
      )
    ).toBeTruthy()
    expect(createMock).not.toHaveBeenCalled()
  })

  it('stays blocked when the tenant changes and then changes back', async () => {
    renderPage()

    await fillForm()
    await screen.findByDisplayValue('2026-12-04')
    // another tab signs in to tenant2, then the lists would reload from it
    localStorage.setItem('mifosTenant', 'tenant2')
    fireEvent.change(screen.getByLabelText('Account Type*'), {
      target: { value: '1' },
    })
    // and back to the first tenant before Submit
    localStorage.removeItem('mifosTenant')

    expect(
      await screen.findByText(
        'You signed in to another tenant in another tab. Please open this page again.'
      )
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Submit' })).toHaveProperty(
      'disabled',
      true
    )
    expect(createMock).not.toHaveBeenCalled()
  })

  it('clears the transfer error when the date is changed', async () => {
    createMock.mockRejectedValue({
      response: {
        data: {
          errors: [
            {
              defaultUserMessage: 'Transaction date cannot be in the future.',
            },
          ],
        },
      },
    })
    renderPage()

    await fillForm()
    await screen.findByDisplayValue('2026-12-04')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await screen.findByText('Transaction date cannot be in the future.')

    fireEvent.change(screen.getByLabelText('Transaction Date*'), {
      target: { value: '2026-12-03' },
    })

    expect(
      screen.queryByText('Transaction date cannot be in the future.')
    ).toBeNull()
  })

  it('keeps the key when the same transfer is typed a bit differently', async () => {
    createMock.mockRejectedValue(new Error('Network error'))
    renderPage()

    await fillForm()
    await screen.findByDisplayValue('2026-12-04')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await screen.findByText('Transfer failed. Please try again.')
    // still 5 and the same description, so it is the same transfer
    fireEvent.change(screen.getByLabelText('Transfer Amount*'), {
      target: { value: '5.00' },
    })
    fireEvent.change(screen.getByLabelText('Description*'), {
      target: { value: 'Rent share  ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(2))

    const keys = createMock.mock.calls.map(
      call => call[1].headers['Idempotency-Key']
    )
    expect(keys[1]).toBe(keys[0])
  })

  it('keeps the key after a 502 answer, as the transfer may have gone through', async () => {
    createMock.mockRejectedValue({ response: { status: 502, data: {} } })
    renderPage()

    await fillForm()
    await screen.findByDisplayValue('2026-12-04')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await screen.findByText('Transfer failed. Please try again.')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(2))

    const keys = createMock.mock.calls.map(
      call => call[1].headers['Idempotency-Key']
    )
    expect(keys[1]).toBe(keys[0])
  })

  it('shows an error when the key cannot be made', async () => {
    vi.stubGlobal('crypto', {
      randomUUID: () => {
        throw new Error('not allowed')
      },
    })
    renderPage()

    await fillForm()
    await screen.findByDisplayValue('2026-12-04')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(
      await screen.findByText('Transfer failed. Please try again.')
    ).toBeTruthy()
    expect(createMock).not.toHaveBeenCalled()
  })

  it('sends both requests to the tenant the form was loaded in', async () => {
    const tenant = getTenantId()
    createMock.mockResolvedValue({ data: { resourceId: 1 } })
    renderPage()

    await fillForm()
    await screen.findByDisplayValue('2026-12-04')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await screen.findByText('Savings account page')

    // every template load and the transfer name the same tenant
    for (const call of templateMock.mock.calls) {
      expect(call[8].headers['Fineract-Platform-TenantId']).toBe(tenant)
    }
    expect(
      createMock.mock.calls[0][1].headers['Fineract-Platform-TenantId']
    ).toBe(tenant)
  })
})

describe('TransferFunds from an overpaid loan', () => {
  // the loan template also says how much was overpaid
  const fakeLoanTemplate = (...args: (number | undefined)[]) =>
    fakeTemplate(...args).then(({ data }) => ({
      data: {
        ...data,
        fromAccount: { accountNo: '000151', productName: 'Personal Loan' },
        transferAmount: 50,
      },
    }))

  const renderLoanPage = () =>
    render(
      <MemoryRouter
        initialEntries={[
          '/clients/720/loans-accounts/151/actions/TransferFunds',
        ]}
      >
        <Routes>
          <Route
            path="/clients/:clientId/general"
            element={<div>Client page</div>}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/TransferFunds"
            element={<TransferFunds />}
          />
        </Routes>
      </MemoryRouter>
    )

  beforeEach(() => {
    templateMock.mockImplementation(fakeLoanTemplate)
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('loads the loan and fills in the overpaid amount', async () => {
    renderLoanPage()

    expect(await screen.findByText('Personal Loan - 000151')).toBeTruthy()
    expect(templateMock).toHaveBeenCalledWith(
      undefined,
      undefined,
      151,
      1,
      undefined,
      undefined,
      undefined,
      undefined,
      { headers: { 'Fineract-Platform-TenantId': getTenantId() } }
    )
    await waitFor(() =>
      expect(screen.getByLabelText('Transfer Amount*')).toHaveProperty(
        'value',
        '50'
      )
    )
  })

  it('keeps an amount typed before the loan is loaded', async () => {
    // the first template request waits until the test answers it
    let answer: () => void = () => {}
    templateMock.mockImplementationOnce(
      (...args: (number | undefined)[]) =>
        new Promise(resolve => {
          answer = () => resolve(fakeLoanTemplate(...args))
        })
    )
    renderLoanPage()

    fireEvent.change(screen.getByLabelText('Transfer Amount*'), {
      target: { value: '5' },
    })
    await act(async () => answer())

    expect(await screen.findByText('Personal Loan - 000151')).toBeTruthy()
    expect(screen.getByLabelText('Transfer Amount*')).toHaveProperty(
      'value',
      '5'
    )
  })

  it('sends the transfer from the loan and goes back to the client', async () => {
    createMock.mockResolvedValue({ data: { resourceId: 1 } })
    renderLoanPage()

    await fillForm('Personal Loan - 000151')
    await screen.findByDisplayValue('2026-12-04')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(await screen.findByText('Client page')).toBeTruthy()
    expect(createMock.mock.calls[0][0]).toMatchObject({
      fromClientId: 720,
      fromAccountType: 1,
      fromAccountId: 151,
      toAccountType: 2,
      toAccountId: 216,
      transferAmount: 5,
    })
  })
})
