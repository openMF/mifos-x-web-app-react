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
import i18next from 'i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import clientsLocale from '@/locales/en-US/clients.json'
import type { RouteSuccessState } from '@/components/custom/route-success-message/RouteSuccessMessage'
import { getTenantId } from '@/lib/http-client'

const { templateMock, submitMock, businessDateMock } = vi.hoisted(() => ({
  templateMock: vi.fn(),
  submitMock: vi.fn(),
  businessDateMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  LoansApi: class {
    template10 = templateMock
    calculateLoanScheduleOrSubmitLoanApplication = submitMock
  },
  GlobalConfigurationApi: class {
    retrieveOneByName = vi.fn().mockResolvedValue({ data: { enabled: true } })
  },
  BusinessDateManagementApi: class {
    getBusinessDate = businessDateMock
  },
}))

// a plain select, so the test can pick an option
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
      {selectOptions.map(opt => (
        <option key={opt.id} value={String(opt.id)}>
          {opt.name}
        </option>
      ))}
    </select>
  ),
}))

import CreateLoanAccount from '../CreateLoanAccount'
import LoanAccountChargesStep from '../loan-account-stepper/LoanAccountChargesStep'
import { createInitialForm, toLoanCharge } from '../loan-account-form'

const clientTemplate = {
  clientName: 'GSoC Check Edit Person',
  productOptions: [
    { id: 1, name: 'Personal Loan' },
    { id: 2, name: 'Car Loan' },
  ],
}

const productTemplate = {
  ...clientTemplate,
  loanOfficerId: 12,
  loanOfficerOptions: [{ id: 12, displayName: 'Dehingia, Bharat' }],
  loanPurposeOptions: [{ id: 58, name: 'PERSONAL' }],
  fundOptions: [{ id: 2, name: 'Agri Loans' }],
  currency: { code: 'USD' },
  principal: 10000,
  numberOfRepayments: 12,
  repaymentEvery: 1,
  repaymentFrequencyType: { id: 2, value: 'Months' },
  interestRatePerPeriod: 12,
  interestRateFrequencyType: { id: 3, value: 'Per year' },
  amortizationType: { id: 1, value: 'Equal installments' },
  interestType: { id: 0, value: 'Declining Balance' },
  interestCalculationPeriodType: { id: 1, value: 'Same as repayment period' },
  transactionProcessingStrategyCode: 'mifos-standard-strategy',
  repaymentFrequencyTypeOptions: [
    { id: 0, value: 'Days' },
    { id: 6, value: 'Semi Monthly' },
    { id: 2, value: 'Months' },
  ],
  amortizationTypeOptions: [{ id: 1, value: 'Equal installments' }],
  interestTypeOptions: [{ id: 0, value: 'Declining Balance' }],
  interestCalculationPeriodTypeOptions: [
    { id: 1, value: 'Same as repayment period' },
  ],
  transactionProcessingStrategyOptions: [
    { code: 'mifos-standard-strategy', name: 'Standard' },
  ],
  charges: [
    {
      chargeId: 4,
      name: 'Disbursement fee',
      amount: 100,
      chargeTimeType: {
        id: 1,
        code: 'chargeTimeType.disbursement',
        value: 'Disbursement',
      },
    },
    {
      chargeId: 18,
      name: 'Dated fee',
      amount: 50,
      chargeTimeType: {
        id: 2,
        code: 'chargeTimeType.specifiedDueDate',
        value: 'Specified due date',
      },
    },
  ],
  chargeOptions: [],
  product: {
    minPrincipal: 1000,
    maxPrincipal: 50000,
    minNumberOfRepayments: 3,
    maxNumberOfRepayments: 36,
    minInterestRatePerPeriod: 5,
    maxInterestRatePerPeriod: 25,
  },
}

/** stands in for the client page and shows the message the form passed on */
const ClientPage = () => {
  const { state } = useLocation() as { state?: RouteSuccessState }
  return (
    <>
      <div>Client page</div>
      {state?.successMessage && <div>{state.successMessage}</div>}
    </>
  )
}

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/clients/760/loans-accounts/create']}>
      <Routes>
        <Route
          path="/clients/:clientId/loans-accounts/create"
          element={<CreateLoanAccount />}
        />
        <Route path="/clients/:clientId/general" element={<ClientPage />} />
      </Routes>
    </MemoryRouter>
  )

/** clicks Next on the open step; any step's Next moves the form on */
const next = () =>
  fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0])

/** picks the product and waits for its defaults */
const pickProduct = async () => {
  await screen.findByLabelText('Product*')
  fireEvent.change(screen.getByLabelText('Product*'), {
    target: { value: '1' },
  })
  await waitFor(() =>
    expect(screen.getByLabelText('Principal*')).toHaveProperty('value', '10000')
  )
  // both dates start as the business date
  await waitFor(() =>
    expect(screen.getByLabelText('Submitted On*')).toHaveProperty(
      'value',
      '2026-12-05'
    )
  )
}

/** the stepper shows its error in every step, so the text can be there more than once */
const findError = async (text: string) =>
  expect((await screen.findAllByText(text)).length).toBeGreaterThan(0)

/** goes from Details to Preview, giving the dated charge its date */
const walkToPreview = () => {
  next() // details -> terms
  next() // terms -> charges
  fireEvent.change(screen.getByLabelText('Date Dated fee'), {
    target: { value: '2026-12-20' },
  })
  next() // charges -> preview
}

describe('CreateLoanAccount', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'clients')) {
      i18next.addResourceBundle('en-US', 'clients', clientsLocale)
    }
    businessDateMock.mockResolvedValue({ data: { date: [2026, 12, 5] } })
    templateMock.mockImplementation(
      (_clientId: number, _groupId: unknown, productId?: number) =>
        Promise.resolve({ data: productId ? productTemplate : clientTemplate })
    )
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('creates the loan with the product defaults and goes back to the client', async () => {
    submitMock.mockResolvedValue({ data: { loanId: 160 } })
    renderPage()

    await pickProduct()
    expect(templateMock).toHaveBeenLastCalledWith(
      760,
      undefined,
      1,
      'individual',
      true,
      true,
      { headers: { 'Fineract-Platform-TenantId': getTenantId() } }
    )
    walkToPreview()
    fireEvent.click(screen.getAllByRole('button', { name: 'Submit' })[0])

    expect(await screen.findByText('Client page')).toBeTruthy()
    const [request, command, options] = submitMock.mock.calls[0]
    expect(command).toBeUndefined()
    expect(request).toMatchObject({
      clientId: 760,
      productId: 1,
      loanType: 'individual',
      submittedOnDate: '2026-12-05',
      expectedDisbursementDate: '2026-12-05',
      principal: 10000,
      loanTermFrequency: 12,
      loanTermFrequencyType: 2,
      numberOfRepayments: 12,
      repaymentFrequencyType: 2,
      interestRatePerPeriod: 12,
      loanOfficerId: 12,
      charges: [
        { chargeId: 4, amount: 100 },
        { chargeId: 18, amount: 50, dueDate: '2026-12-20' },
      ],
    })
    expect(options.headers['Fineract-Platform-TenantId']).toBe(getTenantId())
    expect(options.headers['Idempotency-Key']).toEqual(expect.any(String))
  })

  it('does not go past Terms with a principal above the product maximum', async () => {
    renderPage()

    await pickProduct()
    next()
    fireEvent.change(screen.getByLabelText('Principal*'), {
      target: { value: '60000' },
    })
    next()

    await findError('Principal cannot be more than 50000.')
  })

  it('asks for the date of a charge on a specified due date', async () => {
    renderPage()

    await pickProduct()
    next()
    next()
    next()

    await findError('Pick a date for the charge Dated fee.')
  })

  it('allows a business date that is ahead of the computer date', async () => {
    businessDateMock.mockResolvedValue({ data: { date: [2099, 1, 10] } })
    renderPage()

    await screen.findByLabelText('Product*')
    fireEvent.change(screen.getByLabelText('Product*'), {
      target: { value: '1' },
    })
    await waitFor(() =>
      expect(screen.getByLabelText('Submitted On*')).toHaveProperty(
        'value',
        '2099-01-10'
      )
    )
    next()

    // the date is not taken as a future date
    expect(screen.queryByText(/cannot be in the future/)).toBeNull()
  })

  it('does not allow a submitted on date after the business date', async () => {
    renderPage()

    await pickProduct()
    fireEvent.change(screen.getByLabelText('Submitted On*'), {
      target: { value: '2026-12-06' },
    })
    next()

    await findError('The submitted on date cannot be in the future.')
  })

  it('asks for a whole number of repayments', async () => {
    renderPage()

    await pickProduct()
    next()
    fireEvent.change(screen.getByLabelText('Number of Repayments*'), {
      target: { value: '3.5' },
    })
    next()

    await findError('Number of Repayments must be a whole number.')
  })

  // Fineract refuses a charge of zero as well as a negative one
  it.each(['-1', '0'])('does not allow a charge amount of %s', async amount => {
    renderPage()

    await pickProduct()
    next()
    next()
    fireEvent.change(screen.getByLabelText('Amount Disbursement fee'), {
      target: { value: amount },
    })
    fireEvent.change(screen.getByLabelText('Date Dated fee'), {
      target: { value: '2026-12-20' },
    })
    next()

    await findError(
      'The amount for the charge Disbursement fee must be greater than zero.'
    )
  })

  it('uses only the answer for the latest product pick', async () => {
    // each product request waits until the test answers it
    const answers: ((data: unknown) => void)[] = []
    templateMock.mockImplementation(
      (_clientId: number, _groupId: unknown, productId?: number) =>
        productId
          ? new Promise(resolve => answers.push(data => resolve({ data })))
          : Promise.resolve({ data: clientTemplate })
    )
    renderPage()

    // pick Personal Loan, then Car Loan, then Personal Loan again
    const product = await screen.findByLabelText('Product*')
    fireEvent.change(product, { target: { value: '1' } })
    fireEvent.change(product, { target: { value: '2' } })
    fireEvent.change(product, { target: { value: '1' } })

    // the latest pick answers first, and the officer changes the principal
    await act(async () => answers[2](productTemplate))
    fireEvent.change(screen.getByLabelText('Principal*'), {
      target: { value: '20000' },
    })
    // then the two older picks answer late
    await act(async () => answers[0]({ ...productTemplate, principal: 5000 }))
    await act(async () => answers[1]({ ...productTemplate, principal: 7000 }))

    expect(screen.getByLabelText('Principal*')).toHaveProperty('value', '20000')
  })

  it('does not add a charge that is already on the loan', () => {
    const disbursementFee = {
      id: 4,
      name: 'Disbursement fee',
      amount: 100,
      currency: { code: 'USD' },
      chargeTimeType: { id: 1, code: 'chargeTimeType.disbursement' },
    }
    const template = {
      currency: { code: 'USD' },
      chargeOptions: [disbursementFee],
    }
    const onChange = vi.fn()
    const form = createInitialForm('2026-12-05')
    const { rerender } = render(
      <LoanAccountChargesStep
        formData={form}
        onChange={onChange}
        productTemplate={template}
      />
    )
    fireEvent.change(screen.getByLabelText('Charge'), {
      target: { value: '4' },
    })

    // a new product already brings the same charge
    rerender(
      <LoanAccountChargesStep
        formData={{ ...form, charges: [toLoanCharge(disbursementFee)] }}
        onChange={onChange}
        productTemplate={template}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: /Add Charge/ }))

    expect(onChange).not.toHaveBeenCalled()
  })

  it('does not offer the semi monthly frequency', async () => {
    renderPage()

    await pickProduct()
    next()

    const frequency = screen.getByLabelText('Frequency*')
    expect(frequency.textContent).toContain('Months')
    expect(frequency.textContent).not.toContain('Semi Monthly')
  })

  it('shows the error from Fineract and stays on the form', async () => {
    submitMock.mockRejectedValue({
      response: {
        status: 403,
        data: {
          errors: [{ defaultUserMessage: 'Loan officer is not active.' }],
        },
      },
    })
    renderPage()

    await pickProduct()
    walkToPreview()
    fireEvent.click(screen.getAllByRole('button', { name: 'Submit' })[0])

    await findError('Loan officer is not active.')
    expect(screen.queryByText('Client page')).toBeNull()
  })

  it('sends the same key again when no answer came back', async () => {
    submitMock.mockRejectedValue(new Error('Network error'))
    renderPage()

    await pickProduct()
    walkToPreview()
    fireEvent.click(screen.getAllByRole('button', { name: 'Submit' })[0])
    await findError('Could not create the loan account.')
    fireEvent.click(screen.getAllByRole('button', { name: 'Submit' })[0])
    await waitFor(() => expect(submitMock).toHaveBeenCalledTimes(2))

    const keys = submitMock.mock.calls.map(
      call => call[2].headers['Idempotency-Key']
    )
    expect(keys[1]).toBe(keys[0])
  })

  it('creates the loan with a differential when the product is on a floating rate', async () => {
    templateMock.mockImplementation(
      (_clientId: number, _groupId: unknown, productId?: number) =>
        Promise.resolve({
          data: productId
            ? {
                ...productTemplate,
                isLoanProductLinkedToFloatingRate: true,
                interestRatePerPeriod: undefined,
                interestRateDifferential: 2,
              }
            : clientTemplate,
        })
    )
    submitMock.mockResolvedValue({ data: { loanId: 161 } })
    renderPage()

    await pickProduct()
    next()
    // the Terms step asks for the differential, not the rate
    expect(screen.queryByLabelText('Nominal Interest Rate*')).toBeNull()
    expect(screen.getByLabelText('Interest Rate Differential*')).toHaveProperty(
      'value',
      '2'
    )
    next()
    fireEvent.change(screen.getByLabelText('Date Dated fee'), {
      target: { value: '2026-12-20' },
    })
    next()
    fireEvent.click(screen.getAllByRole('button', { name: 'Submit' })[0])

    expect(await screen.findByText('Client page')).toBeTruthy()
    const [request] = submitMock.mock.calls[0]
    expect(request.interestRateDifferential).toBe(2)
    expect(request.isFloatingInterestRate).toBe(false)
    expect(request.interestRatePerPeriod).toBeUndefined()
  })

  it('does not allow a differential below zero on a floating product', async () => {
    templateMock.mockImplementation(
      (_clientId: number, _groupId: unknown, productId?: number) =>
        Promise.resolve({
          data: productId
            ? {
                ...productTemplate,
                isLoanProductLinkedToFloatingRate: true,
                interestRatePerPeriod: undefined,
                interestRateDifferential: 2,
              }
            : clientTemplate,
        })
    )
    renderPage()

    await pickProduct()
    next()
    fireEvent.change(screen.getByLabelText('Interest Rate Differential*'), {
      target: { value: '-1' },
    })
    next()

    await findError('Interest Rate Differential cannot be less than zero.')
  })

  it('lets the officer follow the floating rate when the product allows it', async () => {
    templateMock.mockImplementation(
      (_clientId: number, _groupId: unknown, productId?: number) =>
        Promise.resolve({
          data: productId
            ? {
                ...productTemplate,
                isLoanProductLinkedToFloatingRate: true,
                isFloatingInterestRate: true,
                interestRatePerPeriod: undefined,
                interestRateDifferential: 2,
              }
            : clientTemplate,
        })
    )
    submitMock.mockResolvedValue({ data: { loanId: 162 } })
    renderPage()

    await pickProduct()
    next() // details -> terms
    const floating = screen.getAllByRole('checkbox', {
      name: 'Is Floating Rate',
    })[0]
    // the loan does not follow the rate until the officer ticks the box
    expect(floating).toHaveProperty('dataset.state', 'unchecked')
    fireEvent.click(floating)
    next() // terms -> charges
    fireEvent.change(screen.getByLabelText('Date Dated fee'), {
      target: { value: '2026-12-20' },
    })
    next() // charges -> preview
    fireEvent.click(screen.getAllByRole('button', { name: 'Submit' })[0])

    expect(await screen.findByText('Client page')).toBeTruthy()
    const [request] = submitMock.mock.calls[0]
    expect(request.isFloatingInterestRate).toBe(true)
  })

  it('does not offer the floating rate when the product does not allow it', async () => {
    templateMock.mockImplementation(
      (_clientId: number, _groupId: unknown, productId?: number) =>
        Promise.resolve({
          data: productId
            ? {
                ...productTemplate,
                isLoanProductLinkedToFloatingRate: true,
                isFloatingInterestRate: false,
                interestRatePerPeriod: undefined,
                interestRateDifferential: 2,
              }
            : clientTemplate,
        })
    )
    submitMock.mockResolvedValue({ data: { loanId: 163 } })
    renderPage()

    await pickProduct()
    walkToPreview()
    // Fineract refuses a true value for such a product
    expect(
      screen.queryAllByRole('checkbox', { name: 'Is Floating Rate' })
    ).toHaveLength(0)
    fireEvent.click(screen.getAllByRole('button', { name: 'Submit' })[0])

    expect(await screen.findByText('Client page')).toBeTruthy()
    const [request] = submitMock.mock.calls[0]
    expect(request.isFloatingInterestRate).toBe(false)
  })

  it('says the loan is waiting for approval when a checker has to see it', async () => {
    // Fineract answers like this when maker checker holds the command
    submitMock.mockResolvedValue({
      data: { commandId: 112, rollbackTransaction: true },
    })
    renderPage()

    await pickProduct()
    walkToPreview()
    fireEvent.click(screen.getAllByRole('button', { name: 'Submit' })[0])

    expect(
      await screen.findByText('Loan account sent for approval.')
    ).toBeTruthy()
    expect(screen.queryByText('Loan account created successfully.')).toBeNull()
  })

  it('keeps the key of an unanswered request when another one is sent between', async () => {
    submitMock.mockRejectedValue(new Error('Network error'))
    renderPage()

    await pickProduct()
    walkToPreview()
    const submit = () =>
      fireEvent.click(screen.getAllByRole('button', { name: 'Submit' })[0])
    /** goes back one step to the charges, changes the fee, and returns */
    const changeFee = (amount: string) => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Previous' })[0])
      fireEvent.change(screen.getByLabelText('Amount Disbursement fee'), {
        target: { value: amount },
      })
      next() // charges -> preview
    }

    // the first loan gets no answer, so it may already be with Fineract
    submit()
    await findError('Could not create the loan account.')

    // the officer changes the loan and sends that one, which also fails
    changeFee('200')
    submit()
    await waitFor(() => expect(submitMock).toHaveBeenCalledTimes(2))

    // then goes back to the first loan and sends it again
    changeFee('100')
    submit()
    await waitFor(() => expect(submitMock).toHaveBeenCalledTimes(3))

    const keys = submitMock.mock.calls.map(
      call => call[2].headers['Idempotency-Key']
    )
    // the first loan must reuse its key, or Fineract can create it twice
    expect(keys[2]).toBe(keys[0])
    expect(keys[1]).not.toBe(keys[0])
  })

  it('keeps the key when a later try of a lost request is refused', async () => {
    submitMock.mockRejectedValueOnce(new Error('Network error'))
    submitMock.mockRejectedValue({
      response: { status: 400, data: { defaultUserMessage: 'Refused' } },
    })
    renderPage()

    await pickProduct()
    walkToPreview()
    const submit = () =>
      fireEvent.click(screen.getAllByRole('button', { name: 'Submit' })[0])

    // the first try is never answered, so Fineract may hold the loan
    submit()
    await findError('Could not create the loan account.')
    // the second try of the same loan is refused, which says nothing about
    // whether the first one got through
    submit()
    await findError('Refused')
    submit()
    await waitFor(() => expect(submitMock).toHaveBeenCalledTimes(3))

    const keys = submitMock.mock.calls.map(
      call => call[2].headers['Idempotency-Key']
    )
    expect(keys[1]).toBe(keys[0])
    expect(keys[2]).toBe(keys[0])
  })

  it('waits for the business date before calling a date a future one', async () => {
    let settle: (value: unknown) => void = () => {}
    businessDateMock.mockReturnValue(
      new Promise(resolve => {
        settle = resolve
      })
    )
    renderPage()

    await screen.findByLabelText('Product*')
    fireEvent.change(screen.getByLabelText('Product*'), {
      target: { value: '1' },
    })
    await waitFor(() =>
      expect(screen.getByLabelText('Principal*')).toHaveProperty(
        'value',
        '10000'
      )
    )

    // the tenant is ahead of this computer, and its date is still loading
    fireEvent.change(screen.getByLabelText('Submitted On*'), {
      target: { value: '2027-01-20' },
    })
    fireEvent.change(screen.getByLabelText('Expected Disbursement On*'), {
      target: { value: '2027-01-20' },
    })
    next()

    // the form does not call it a future date while it cannot know
    expect(
      screen.queryAllByText('The submitted on date cannot be in the future.')
    ).toHaveLength(0)

    await act(async () => {
      settle({ data: { date: [2026, 12, 5] } })
    })
  })

  it('does not allow a negative rate on a product with no minimum', async () => {
    templateMock.mockImplementation(
      (_clientId: number, _groupId: unknown, productId?: number) =>
        Promise.resolve({
          data: productId
            ? {
                ...productTemplate,
                product: {
                  ...productTemplate.product,
                  minInterestRatePerPeriod: undefined,
                  maxInterestRatePerPeriod: undefined,
                },
              }
            : clientTemplate,
        })
    )
    renderPage()

    await pickProduct()
    next()
    fireEvent.change(screen.getByLabelText('Nominal Interest Rate*'), {
      target: { value: '-1' },
    })
    next()

    await findError('Nominal Interest Rate cannot be less than zero.')
    expect(submitMock).not.toHaveBeenCalled()
  })

  it('does not allow a differential above the product maximum', async () => {
    templateMock.mockImplementation(
      (_clientId: number, _groupId: unknown, productId?: number) =>
        Promise.resolve({
          data: productId
            ? {
                ...productTemplate,
                isLoanProductLinkedToFloatingRate: true,
                interestRatePerPeriod: undefined,
                interestRateDifferential: 2,
                product: {
                  ...productTemplate.product,
                  minDifferentialLendingRate: 1,
                  maxDifferentialLendingRate: 3,
                },
              }
            : clientTemplate,
        })
    )
    renderPage()

    await pickProduct()
    next()
    fireEvent.change(screen.getByLabelText('Interest Rate Differential*'), {
      target: { value: '4' },
    })
    next()

    await findError('Interest Rate Differential cannot be more than 3.')
    expect(submitMock).not.toHaveBeenCalled()
  })

  it('keeps a disbursement date typed before the business date arrives', async () => {
    let settle: (value: unknown) => void = () => {}
    businessDateMock.mockReturnValue(
      new Promise(resolve => {
        settle = resolve
      })
    )
    renderPage()

    // the dates only show once a product is picked, and start empty
    await screen.findByLabelText('Product*')
    fireEvent.change(screen.getByLabelText('Product*'), {
      target: { value: '1' },
    })
    await waitFor(() =>
      expect(screen.getByLabelText('Principal*')).toHaveProperty(
        'value',
        '10000'
      )
    )
    expect(screen.getByLabelText('Submitted On*')).toHaveProperty('value', '')
    fireEvent.change(screen.getByLabelText('Expected Disbursement On*'), {
      target: { value: '2026-12-22' },
    })

    await act(async () => {
      settle({ data: { date: [2026, 12, 5] } })
    })

    // the business date fills the empty one and leaves the typed one alone
    await waitFor(() =>
      expect(screen.getByLabelText('Submitted On*')).toHaveProperty(
        'value',
        '2026-12-05'
      )
    )
    expect(screen.getByLabelText('Expected Disbursement On*')).toHaveProperty(
      'value',
      '2026-12-22'
    )
  })

  it('does not allow a charge date before the expected disbursement date', async () => {
    renderPage()

    await pickProduct()
    next()
    next()
    // the loan is disbursed on 2026-12-05
    fireEvent.change(screen.getByLabelText('Date Dated fee'), {
      target: { value: '2026-12-01' },
    })
    next()

    await findError(
      'The date for the charge Dated fee cannot be before the expected disbursement date.'
    )
  })
})
