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
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import clientsLocale from '@/locales/en-US/clients.json'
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

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/clients/760/loans-accounts/create']}>
      <Routes>
        <Route
          path="/clients/:clientId/loans-accounts/create"
          element={<CreateLoanAccount />}
        />
        <Route
          path="/clients/:clientId/general"
          element={<div>Client page</div>}
        />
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

  it('does not allow a negative charge amount', async () => {
    renderPage()

    await pickProduct()
    next()
    next()
    fireEvent.change(screen.getByLabelText('Amount Disbursement fee'), {
      target: { value: '-1' },
    })
    fireEvent.change(screen.getByLabelText('Date Dated fee'), {
      target: { value: '2026-12-20' },
    })
    next()

    await findError(
      'The amount for the charge Disbursement fee cannot be negative.'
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
})
