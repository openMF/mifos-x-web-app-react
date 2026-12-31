/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { StrictMode } from 'react'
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
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import productsLocale from '@/locales/en-US/products.json'
// The fields a Fineract sandbox sends with the loan product template
import sandboxTemplate from '../../__tests__/fixtures/loanProductTemplate.json'
// tenant2's interest recalculation options
import recalculationOptions from './fixtures/interestRecalculationOptions.json'

const { retrieveTemplateMock, createLoanProductMock } = vi.hoisted(() => ({
  retrieveTemplateMock: vi.fn(),
  createLoanProductMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  LoanProductsApi: class {
    retrieveTemplate11 = retrieveTemplateMock
    createLoanProduct = createLoanProductMock
  },
}))

import LoanProductTemplateWizard from '../wizard/LoanProductTemplateWizard'

const ADVANCED = 'advanced-payment-allocation-strategy'
// Every step is mounted, the Classic Charges and Accounting steps included
const PAGE_TIMEOUT = 30_000

const template = {
  ...sandboxTemplate,
  ...recalculationOptions,
  currencyOptions: [
    { code: 'USD', name: 'US Dollar', displayLabel: 'US Dollar ($)' },
  ],
  chargeOptions: [],
  delinquencyBucketOptions: [{ id: 3, name: 'Standard' }],
}

/** Shows where the router is, so a test can check the URL. */
const Location = () => {
  const { pathname, search } = useLocation()
  return <p data-testid="location">{pathname + search}</p>
}

const renderWizard = async (
  path = '/products/loan-products/create/personal-loan'
) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Location />
      <Routes>
        <Route
          path="/products/loan-products/create"
          element={<p>Template cards</p>}
        />
        <Route
          path="/products/loan-products/create/:template"
          element={<LoanProductTemplateWizard />}
        />
        <Route path="/products/loan-products" element={<p>List</p>} />
      </Routes>
    </MemoryRouter>
  )
  // The steps appear once the template has loaded
  if (!path.includes('no-such-loan')) {
    await screen.findByRole('button', { name: /^Details, / })
  }
}

const location = () => screen.getByTestId('location').textContent

const header = (name: RegExp) => screen.getByRole('button', { name })

/** The open step's region: its fields and its footer. */
const openStep = () =>
  screen.getAllByRole('region').find(region => !region.hasAttribute('inert'))!

/** A field by its label; a required one's label ends in " *". */
const labelled = (label: string) =>
  new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( \\*)?$`)

const input = (label: string) =>
  within(openStep()).getByLabelText(labelled(label)) as HTMLInputElement

const type = (label: string, value: string) =>
  fireEvent.change(input(label), { target: { value } })

const choose = async (label: string, option: string) => {
  fireEvent.pointerDown(
    within(openStep()).getByRole('combobox', { name: label }),
    {
      button: 0,
      pointerType: 'mouse',
    }
  )
  fireEvent.click(await screen.findByRole('option', { name: option }))
}

const goTo = (name: RegExp) => fireEvent.click(header(name))

const create = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Create loan product' }))

describe(
  'LoanProductTemplateWizard for Personal Loan',
  { timeout: PAGE_TIMEOUT },
  () => {
    beforeAll(() => {
      if (!i18next.hasResourceBundle('en-US', 'products')) {
        i18next.addResourceBundle('en-US', 'products', productsLocale)
      }
    })

    beforeEach(() => {
      retrieveTemplateMock.mockReset()
      retrieveTemplateMock.mockResolvedValue({ data: template })
      createLoanProductMock.mockReset()
      createLoanProductMock.mockResolvedValue({ data: { resourceId: 1 } })
    })

    afterEach(() => {
      cleanup()
    })

    it('opens on Details, with the template’s currency chosen', async () => {
      await renderWizard()

      expect(header(/^Details, open$/)).toBeTruthy()
      expect(input('Loan product name')).toBeTruthy()
      expect(
        screen.getByRole('region', { name: 'Currency' }).textContent
      ).toContain('US Dollar ($)')
    })

    it('sends a path no template has back to the template cards', async () => {
      await renderWizard('/products/loan-products/create/no-such-loan')

      expect(await screen.findByText('Template cards')).toBeTruthy()
    })

    it('opens the step the URL names, and keeps the URL on the open step', async () => {
      await renderWizard(
        '/products/loan-products/create/personal-loan?step=terms'
      )

      expect(header(/^Terms, open$/)).toBeTruthy()

      goTo(/^Settings/)

      expect(location()).toBe(
        '/products/loan-products/create/personal-loan?step=settings'
      )
      expect(document.activeElement).toBe(header(/^Settings, open$/))
    })

    it('shows a field’s error once it loses focus, tied to the input', async () => {
      await renderWizard()
      const name = input('Loan product name')

      expect(name.getAttribute('aria-invalid')).toBeNull()

      fireEvent.blur(name)

      const error = screen.getByText('This field is required')
      expect(name.getAttribute('aria-invalid')).toBe('true')
      expect(name.getAttribute('aria-describedby')).toContain(error.id)
    })

    it('asks for the two due days only on the semi-monthly frequency', async () => {
      await renderWizard(
        '/products/loan-products/create/personal-loan?step=terms'
      )
      const step = openStep()

      await choose('Repaid every – period', 'Semi-monthly')

      expect(
        within(step).getByRole('combobox', {
          name: 'First repayment day of month',
        })
      ).toBeTruthy()
      expect(input('Repaid every – value').disabled).toBe(true)

      await choose('Repaid every – period', 'Months')

      expect(
        within(step).queryByText('First repayment day of month')
      ).toBeNull()
      expect(input('Repaid every – value').disabled).toBe(false)
    })

    it('counts the grace periods in the repayment period', async () => {
      await renderWizard(
        '/products/loan-products/create/personal-loan?step=settings'
      )

      expect(
        within(openStep()).getAllByText('Counted in repayment periods (Months)')
      ).toHaveLength(3)
    })

    it('says why a grace period as long as the loan is refused', async () => {
      await renderWizard(
        '/products/loan-products/create/personal-loan?step=settings'
      )
      const grace = input('Grace on principal payment')

      fireEvent.change(grace, { target: { value: '12' } })
      fireEvent.blur(grace)

      expect(
        screen.getByText('Must be less than the number of repayments (12)')
      ).toBeTruthy()
    })

    it('keeps what was typed when a load it stopped waiting for ends', async () => {
      // StrictMode mounts twice: the first mount's load is the stale one
      let endStaleLoad: (response: unknown) => void = () => {}
      retrieveTemplateMock
        .mockImplementationOnce(
          () => new Promise(resolve => (endStaleLoad = resolve))
        )
        .mockResolvedValueOnce({ data: template })
      render(
        <StrictMode>
          <MemoryRouter
            initialEntries={[
              '/products/loan-products/create/personal-loan?step=terms',
            ]}
          >
            <Routes>
              <Route
                path="/products/loan-products/create/:template"
                element={<LoanProductTemplateWizard />}
              />
            </Routes>
          </MemoryRouter>
        </StrictMode>
      )
      const principal = (await screen.findByLabelText(
        labelled('Principal amount')
      )) as HTMLInputElement

      fireEvent.change(principal, { target: { value: '777' } })
      await act(async () => {
        endStaleLoad({ data: { ...template, principal: 1000 } })
      })

      expect(retrieveTemplateMock).toHaveBeenCalledTimes(2)
      expect(principal.value).toBe('777')
    })
    it('marks a step left with problems as needing attention', async () => {
      await renderWizard()

      goTo(/^Terms/)

      expect(header(/^Details, needs attention$/)).toBeTruthy()
    })

    it('does not send a form with problems, and says which steps to fix', async () => {
      await renderWizard(
        '/products/loan-products/create/personal-loan?step=review'
      )

      create()

      const alert = await screen.findByRole('alert')
      expect(createLoanProductMock).not.toHaveBeenCalled()
      expect(
        within(alert)
          .getAllByRole('button')
          .map(button => button.textContent)
      ).toEqual(['Go to Details', 'Go to Terms'])

      fireEvent.click(
        within(alert).getByRole('button', { name: 'Go to Details' })
      )

      expect(document.activeElement).toBe(header(/^Details, needs attention$/))
      expect(
        screen.getAllByText('This field is required').length
      ).toBeGreaterThan(0)
    })

    it('creates the product with the advanced strategy and its allocation', async () => {
      await renderWizard()
      type('Loan product name', 'Personal Loan – React')
      type('Short name', 'PLR')
      goTo(/^Terms/)
      type('Principal amount', '50000')
      type('Nominal interest rate', '12')
      goTo(/^Review/)

      create()

      await waitFor(() =>
        expect(createLoanProductMock).toHaveBeenCalledTimes(1)
      )
      const request = createLoanProductMock.mock.calls[0][0]
      expect(request).toMatchObject({
        name: 'Personal Loan – React',
        shortName: 'PLR',
        currencyCode: 'USD',
        principal: 50000,
        interestRatePerPeriod: 12,
        transactionProcessingStrategyCode: ADVANCED,
        loanScheduleType: 'PROGRESSIVE',
        accountingRule: 1,
        locale: 'en',
      })
      expect(request.paymentAllocation[0].transactionType).toBe('DEFAULT')
      expect(request).not.toHaveProperty('firstRepaymentDayOfMonth')
      expect(await screen.findByText('List')).toBeTruthy()
    })

    it('shows Fineract’s refusal and keeps the form', async () => {
      createLoanProductMock.mockRejectedValue({
        isAxiosError: true,
        response: {
          data: {
            errors: [
              { defaultUserMessage: 'Loan product name already exists' },
            ],
          },
        },
      })
      await renderWizard()
      type('Loan product name', 'Personal Loan – React')
      type('Short name', 'PLR')
      goTo(/^Terms/)
      type('Principal amount', '50000')
      type('Nominal interest rate', '12')
      goTo(/^Review/)

      create()

      expect((await screen.findByRole('alert')).textContent).toContain(
        'Loan product name already exists'
      )
      expect(screen.getByDisplayValue('Personal Loan – React')).toBeTruthy()
    })

    it('locks the form while Create is pending, then focuses a refusal', async () => {
      let refuse: (error: unknown) => void = () => {}
      createLoanProductMock.mockImplementation(
        () => new Promise((_resolve, reject) => (refuse = reject))
      )
      await renderWizard()
      type('Loan product name', 'Personal Loan – React')
      type('Short name', 'PLR')
      goTo(/^Terms/)
      type('Principal amount', '50000')
      type('Nominal interest rate', '12')
      goTo(/^Review/)

      create()

      const form = header(/^Review, open$/).closest('[aria-busy]')!
      await waitFor(() => expect(form.hasAttribute('inert')).toBe(true))

      await act(async () => {
        refuse({
          response: {
            data: {
              errors: [{ defaultUserMessage: 'Short name already exists' }],
            },
          },
        })
      })

      const alert = await screen.findByText('Short name already exists')
      expect(form.hasAttribute('inert')).toBe(false)
      expect(document.activeElement).toBe(alert)
    })

    it('keeps Fineract’s refusal while looking around, until a value changes', async () => {
      createLoanProductMock.mockRejectedValue({
        response: {
          data: {
            errors: [
              { defaultUserMessage: 'Loan product name already exists' },
            ],
          },
        },
      })
      await renderWizard()
      type('Loan product name', 'Personal Loan – React')
      type('Short name', 'PLR')
      goTo(/^Terms/)
      type('Principal amount', '50000')
      type('Nominal interest rate', '12')
      goTo(/^Review/)
      create()
      const refusal = 'Loan product name already exists'
      await screen.findByText(refusal)

      goTo(/^Details/)
      goTo(/^Review/)

      expect(screen.getByText(refusal)).toBeTruthy()

      goTo(/^Details/)
      type('Loan product name', 'Personal Loan – React 2')
      goTo(/^Review/)

      expect(screen.queryByText(refusal)).toBeNull()
    })

    it('keeps the Personal Loan Settings step free of Two Wheeler’s fields', async () => {
      await renderWizard(
        '/products/loan-products/create/personal-loan?step=settings'
      )

      expect(screen.queryByText('Delinquency bucket')).toBeNull()
      expect(
        screen.queryByText(/^Disbursed amount percentage for down payment/)
      ).toBeNull()
      // Nor the schedule choices Auto and Consumer Durable offer
      expect(screen.queryByText('Loan schedule type')).toBeNull()
      expect(screen.queryByRole('checkbox')).toBeNull()
    })
  }
)

describe(
  'LoanProductTemplateWizard for Two Wheeler Loan',
  { timeout: PAGE_TIMEOUT },
  () => {
    const TWO_WHEELER = '/products/loan-products/create/two-wheeler-loan'

    beforeAll(() => {
      if (!i18next.hasResourceBundle('en-US', 'products')) {
        i18next.addResourceBundle('en-US', 'products', productsLocale)
      }
    })

    beforeEach(() => {
      retrieveTemplateMock.mockReset()
      retrieveTemplateMock.mockResolvedValue({ data: template })
      createLoanProductMock.mockReset()
      createLoanProductMock.mockResolvedValue({ data: { resourceId: 1 } })
    })

    afterEach(() => {
      cleanup()
    })

    const name = () => {
      type('Loan product name', 'Two Wheeler – React')
      type('Short name', 'TWR')
    }

    it('opens on Two Wheeler’s own starting values', async () => {
      await renderWizard(`${TWO_WHEELER}?step=terms`)

      expect(
        screen.getByRole('heading', { name: 'Create Two Wheeler Loan product' })
      ).toBeTruthy()
      expect(input('Principal amount').value).toBe('80000')
      expect(input('Number of repayments').value).toBe('36')
      expect(input('Nominal interest rate').value).toBe('14')
      expect(
        within(openStep()).getByRole('combobox', {
          name: 'Interest rate frequency',
        }).textContent
      ).toBe('Per year')
    })

    it('sends the down payment % and the bucket, with None as no bucket', async () => {
      await renderWizard(TWO_WHEELER)
      name()
      goTo(/^Settings/)
      expect(input('Disbursed amount percentage for down payment').value).toBe(
        '20'
      )
      type('Disbursed amount percentage for down payment', '25')
      await choose('Delinquency bucket', 'Standard')
      await choose('Delinquency bucket', 'None')
      goTo(/^Review/)

      create()

      await waitFor(() =>
        expect(createLoanProductMock).toHaveBeenCalledTimes(1)
      )
      expect(createLoanProductMock.mock.calls[0][0]).toMatchObject({
        description: 'Two Wheeler Loan Product',
        enableDownPayment: true,
        disbursedAmountPercentageForDownPayment: 25,
        delinquencyBucketId: null,
        interestRateFrequencyType: 3,
      })
    })

    it('sends the chosen bucket by its id, named on Review', async () => {
      await renderWizard(TWO_WHEELER)
      name()
      goTo(/^Settings/)
      await choose('Delinquency bucket', 'Standard')
      goTo(/^Review/)

      expect(
        screen.getByRole('region', { name: 'Review' }).textContent
      ).toContain('Standard')

      create()

      await waitFor(() =>
        expect(createLoanProductMock).toHaveBeenCalledTimes(1)
      )
      expect(createLoanProductMock.mock.calls[0][0].delinquencyBucketId).toBe(3)
    })

    it('refuses a down payment over 100%, on the field', async () => {
      await renderWizard(`${TWO_WHEELER}?step=settings`)
      const downPayment = input('Disbursed amount percentage for down payment')

      fireEvent.change(downPayment, { target: { value: '101' } })
      fireEvent.blur(downPayment)

      expect(screen.getByText('Must be at most 100')).toBeTruthy()

      goTo(/^Review/)
      create()

      const alert = await screen.findByRole('alert')
      expect(createLoanProductMock).not.toHaveBeenCalled()
      expect(alert.textContent).toContain('Go to Settings')
    })
  }
)

describe(
  'LoanProductTemplateWizard for Auto and Consumer Durable Loan',
  { timeout: PAGE_TIMEOUT },
  () => {
    const AUTO = '/products/loan-products/create/auto-loan'
    const CONSUMER_DURABLE =
      '/products/loan-products/create/consumer-durable-loan'

    beforeAll(() => {
      if (!i18next.hasResourceBundle('en-US', 'products')) {
        i18next.addResourceBundle('en-US', 'products', productsLocale)
      }
    })

    beforeEach(() => {
      retrieveTemplateMock.mockReset()
      retrieveTemplateMock.mockResolvedValue({ data: template })
      createLoanProductMock.mockReset()
      createLoanProductMock.mockResolvedValue({ data: { resourceId: 1 } })
    })

    afterEach(() => {
      cleanup()
    })

    const fillIn = () => {
      type('Loan product name', 'Auto – React')
      type('Short name', 'ALR')
      goTo(/^Terms/)
      type('Principal amount', '500000')
      type('Nominal interest rate', '10')
    }

    const checkbox = (name: string) =>
      within(openStep()).getByRole('checkbox', { name })

    it('drops Payment Allocation for a Cumulative schedule and sends no allocation', async () => {
      await renderWizard(AUTO)
      fillIn()
      goTo(/^Settings/)
      expect(header(/^Payment Allocation/)).toBeTruthy()

      await choose('Loan schedule type', 'Cumulative')

      expect(
        screen.queryByRole('button', { name: /^Payment Allocation/ })
      ).toBeNull()
      expect(
        within(openStep()).getByRole('combobox', { name: 'Repayment strategy' })
          .textContent
      ).toBe('Creocore Unique')
      expect(screen.queryByText('Loan schedule processing type')).toBeNull()
      await choose(
        'Repayment strategy',
        'Penalties, Fees, Interest, Principal order'
      )
      goTo(/^Review/)

      create()

      await waitFor(() =>
        expect(createLoanProductMock).toHaveBeenCalledTimes(1)
      )
      const request = createLoanProductMock.mock.calls[0][0]
      expect(request).toMatchObject({
        loanScheduleType: 'CUMULATIVE',
        transactionProcessingStrategyCode: 'mifos-standard-strategy',
      })
      expect(request).not.toHaveProperty('paymentAllocation')
      expect(request).not.toHaveProperty('loanScheduleProcessingType')
      expect(request).not.toHaveProperty('chargeOffBehaviour')
    })

    it('hides the down payment details once down payment is off, and says No on Review', async () => {
      await renderWizard(AUTO)
      fillIn()
      goTo(/^Settings/)
      expect(input('Disbursed amount percentage for down payment').value).toBe(
        '35'
      )

      fireEvent.click(checkbox('Enable down payment'))

      expect(
        screen.queryByText(/^Disbursed amount percentage for down payment/)
      ).toBeNull()
      expect(
        screen.queryByText('Enable auto repayment for down payment')
      ).toBeNull()
      goTo(/^Review/)
      const review = screen.getByRole('region', { name: 'Review' })
      expect(
        within(review).getByText('Enable down payment').nextElementSibling
          ?.textContent
      ).toBe('No')

      create()

      await waitFor(() =>
        expect(createLoanProductMock).toHaveBeenCalledTimes(1)
      )
      const request = createLoanProductMock.mock.calls[0][0]
      expect(request.enableDownPayment).toBe(false)
      expect(request).not.toHaveProperty(
        'disbursedAmountPercentageForDownPayment'
      )
      expect(request).not.toHaveProperty('enableAutoRepaymentForDownPayment')
    })

    it('asks for the custom days in year strategy only for actual days', async () => {
      await renderWizard(`${AUTO}?step=settings`)
      expect(screen.queryByText(/^Days in year custom strategy/)).toBeNull()

      await choose('Days in year', 'Actual')

      expect(
        within(openStep()).getByRole('combobox', {
          name: /^Days in year custom strategy/,
        })
      ).toBeTruthy()
    })

    it('offers top-up loans on Consumer Durable, and sends the choice', async () => {
      await renderWizard(CONSUMER_DURABLE)
      fillIn()
      goTo(/^Settings/)

      fireEvent.click(checkbox('Allow top-up loans'))
      goTo(/^Review/)
      const review = screen.getByRole('region', { name: 'Review' })
      expect(
        within(review).getByText('Allow top-up loans').nextElementSibling
          ?.textContent
      ).toBe('Yes')

      create()

      await waitFor(() =>
        expect(createLoanProductMock).toHaveBeenCalledTimes(1)
      )
      expect(createLoanProductMock.mock.calls[0][0]).toMatchObject({
        canUseForTopup: true,
        loanScheduleType: 'PROGRESSIVE',
        transactionProcessingStrategyCode: ADVANCED,
      })
    })

    it('keeps top-up loans off Auto', async () => {
      await renderWizard(`${AUTO}?step=settings`)

      expect(screen.queryByText('Allow top-up loans')).toBeNull()
    })

    it('starts interest recalculation complete, and sends a monthly rest on a day', async () => {
      await renderWizard(AUTO)
      fillIn()
      goTo(/^Settings/)
      expect(screen.queryByText(/^Advance payments adjustment type/)).toBeNull()

      fireEvent.click(checkbox('Recalculate interest'))

      const combobox = (name: RegExp) =>
        within(openStep()).getByRole('combobox', { name })
      expect(combobox(/^Advance payments adjustment type/).textContent).toBe(
        'Adjust last, unpaid period'
      )
      expect(
        combobox(/^Pre-closure interest calculation rule/).textContent
      ).toBe('Till pre-close date')
      expect(screen.queryByText(/^Frequency for compounding/)).toBeNull()
      await choose(
        'Frequency for recalculating outstanding principal',
        'Monthly'
      )
      type('Frequency interval for recalculation', '2')
      expect(combobox(/^Recalculate on nth day/).textContent).toBe('First')
      await choose('Recalculate on nth day', 'On day')
      await choose('Recalculate on day', '15')
      goTo(/^Review/)

      create()

      await waitFor(() =>
        expect(createLoanProductMock).toHaveBeenCalledTimes(1)
      )
      const request = createLoanProductMock.mock.calls[0][0]
      expect(request).toMatchObject({
        isInterestRecalculationEnabled: true,
        preClosureInterestCalculationStrategy: 1,
        rescheduleStrategyMethod: 4,
        interestRecalculationCompoundingMethod: 0,
        recalculationRestFrequencyType: 4,
        recalculationRestFrequencyInterval: 2,
        recalculationRestFrequencyNthDayType: -2,
        recalculationRestFrequencyOnDayType: 15,
        isArrearsBasedOnOriginalSchedule: false,
        disallowInterestCalculationOnPastDue: false,
      })
      // Left behind by the nth weekday, which "on day" hides
      expect(request).not.toHaveProperty(
        'recalculationRestFrequencyDayOfWeekType'
      )
    })

    it('says why Fineract would refuse recalculation, and does not send it', async () => {
      await renderWizard(AUTO)
      fillIn()
      goTo(/^Settings/)
      fireEvent.click(checkbox('Recalculate interest'))

      fireEvent.click(
        checkbox('Calculate interest for exact days in partial period')
      )

      const recalculate = checkbox('Recalculate interest')
      fireEvent.blur(recalculate)
      const error = within(openStep()).getByText(
        'Interest recalculation needs daily interest, or interest for exact days in a partial period'
      )
      expect(recalculate.getAttribute('aria-describedby')).toContain(error.id)
      goTo(/^Review/)
      create()

      const alert = await screen.findByRole('alert')
      expect(alert.textContent).toContain('Go to Settings')
      expect(createLoanProductMock).not.toHaveBeenCalled()
    })

    it('offers a Cumulative Consumer Durable product the other reschedule strategies', async () => {
      await renderWizard(CONSUMER_DURABLE)
      fillIn()
      goTo(/^Settings/)
      await choose('Loan schedule type', 'Cumulative')
      fireEvent.click(checkbox('Recalculate interest'))

      expect(
        screen.queryByText(
          'Do not calculate interest on past due principal balances'
        )
      ).toBeNull()
      fireEvent.pointerDown(
        within(openStep()).getByRole('combobox', {
          name: /^Advance payments adjustment type/,
        }),
        { button: 0, pointerType: 'mouse' }
      )
      expect(
        (await screen.findAllByRole('option')).map(option => option.textContent)
      ).toEqual([
        'Reduce EMI amount',
        'Reduce number of installments',
        'Reschedule next repayments',
      ])
    })
  }
)

describe(
  'LoanProductTemplateWizard for Education and Agriculture Loan',
  { timeout: PAGE_TIMEOUT },
  () => {
    const EDUCATION = '/products/loan-products/create/education-loan'
    const AGRICULTURE = '/products/loan-products/create/agriculture-loan'

    beforeAll(() => {
      if (!i18next.hasResourceBundle('en-US', 'products')) {
        i18next.addResourceBundle('en-US', 'products', productsLocale)
      }
    })

    beforeEach(() => {
      retrieveTemplateMock.mockReset()
      retrieveTemplateMock.mockResolvedValue({ data: template })
      createLoanProductMock.mockReset()
      createLoanProductMock.mockResolvedValue({ data: { resourceId: 1 } })
    })

    afterEach(() => {
      cleanup()
    })

    const name = (shortName: string) => {
      type('Loan product name', `${shortName} – React`)
      type('Short name', shortName)
    }

    it('runs Education without Payment Allocation, and sends its tranches', async () => {
      await renderWizard(EDUCATION)
      name('EDU')
      expect(
        screen.getByRole('heading', { name: 'Create Education Loan product' })
      ).toBeTruthy()
      expect(
        screen.queryByRole('button', { name: /^Payment Allocation/ })
      ).toBeNull()
      goTo(/^Settings/)
      expect(input('Maximum number of tranches').value).toBe('8')
      expect(input('Grace on principal payment').value).toBe('24')
      expect(screen.queryByText('Loan schedule type')).toBeNull()

      const tranches = input('Maximum number of tranches')
      fireEvent.change(tranches, { target: { value: '1' } })
      fireEvent.blur(tranches)
      expect(screen.getByText('Must be at least 2')).toBeTruthy()
      type('Maximum number of tranches', '3')
      goTo(/^Review/)

      create()

      await waitFor(() =>
        expect(createLoanProductMock).toHaveBeenCalledTimes(1)
      )
      const request = createLoanProductMock.mock.calls[0][0]
      expect(request).toMatchObject({
        description: 'Education Loan Product',
        loanScheduleType: 'CUMULATIVE',
        transactionProcessingStrategyCode: 'mifos-standard-strategy',
        interestCalculationPeriodType: 0,
        multiDisburseLoan: true,
        maxTrancheCount: 3,
        graceOnPrincipalPayment: 24,
      })
      expect(request).not.toHaveProperty('paymentAllocation')
    })

    it('runs Agriculture as one repayment after 12 months, and sends its NPA days', async () => {
      await renderWizard(AGRICULTURE)
      name('AGRI')
      goTo(/^Terms/)
      expect(input('Number of repayments').value).toBe('1')
      expect(input('Repaid every – value').value).toBe('12')
      goTo(/^Settings/)
      expect(input('Days overdue before NPA').value).toBe('180')
      expect(screen.queryByText('Grace on principal payment')).toBeNull()
      type('Days overdue before NPA', '360')
      goTo(/^Review/)

      create()

      await waitFor(() =>
        expect(createLoanProductMock).toHaveBeenCalledTimes(1)
      )
      const request = createLoanProductMock.mock.calls[0][0]
      expect(request).toMatchObject({
        description: 'Agriculture Loan Product',
        loanScheduleType: 'CUMULATIVE',
        transactionProcessingStrategyCode:
          'principal-interest-penalties-fees-order-strategy',
        interestType: 1,
        numberOfRepayments: 1,
        repaymentEvery: 12,
        overdueDaysForNPA: 360,
      })
      expect(request).not.toHaveProperty('multiDisburseLoan')
    })
  }
)

describe(
  'LoanProductTemplateWizard for Gold Loan and Loan vs Securities',
  { timeout: PAGE_TIMEOUT },
  () => {
    const GOLD = '/products/loan-products/create/gold-loan'
    const SECURITIES = '/products/loan-products/create/loan-against-securities'

    beforeAll(() => {
      if (!i18next.hasResourceBundle('en-US', 'products')) {
        i18next.addResourceBundle('en-US', 'products', productsLocale)
      }
    })

    beforeEach(() => {
      retrieveTemplateMock.mockReset()
      retrieveTemplateMock.mockResolvedValue({ data: template })
      createLoanProductMock.mockReset()
      createLoanProductMock.mockResolvedValue({ data: { resourceId: 1 } })
    })

    afterEach(() => {
      cleanup()
    })

    const fillIn = (shortName: string) => {
      type('Loan product name', `${shortName} – React`)
      type('Short name', shortName)
      goTo(/^Terms/)
      type('Principal amount', '50000')
      type('Nominal interest rate', '12')
    }

    const checkbox = (name: string) =>
      within(openStep()).getByRole('checkbox', { name })

    const MANDATORY = 'Mandatory guarantee (%)'
    const OWN_FUNDS = 'Minimum guarantee from own funds (%)'
    const SUM_ERROR = 'Must be at least the sum of the two minimum guarantees'

    it('runs Gold with an arrears tolerance, and sends the guarantee it holds', async () => {
      await renderWizard(GOLD)
      expect(
        screen.getByRole('heading', { name: 'Create Gold Loan product' })
      ).toBeTruthy()
      fillIn('GOLD')
      goTo(/^Settings/)
      expect(input('In arrears tolerance').value).toBe('50')
      expect(within(openStep()).queryByText('Recalculate interest')).toBeNull()
      expect(within(openStep()).queryByText(MANDATORY)).toBeNull()

      fireEvent.click(checkbox('Place guarantee funds on hold'))
      const mandatory = input(MANDATORY)
      fireEvent.change(mandatory, { target: { value: '10' } })
      type(OWN_FUNDS, '11')
      fireEvent.blur(mandatory)
      expect(screen.getByText(SUM_ERROR)).toBeTruthy()

      type(OWN_FUNDS, '4')
      expect(screen.queryByText(SUM_ERROR)).toBeNull()
      type('In arrears tolerance', '25')
      goTo(/^Review/)
      create()

      await waitFor(() =>
        expect(createLoanProductMock).toHaveBeenCalledTimes(1)
      )
      const request = createLoanProductMock.mock.calls[0][0]
      expect(request).toMatchObject({
        description: 'Gold Loan Product',
        loanScheduleType: 'PROGRESSIVE',
        transactionProcessingStrategyCode: ADVANCED,
        holdGuaranteeFunds: true,
        mandatoryGuarantee: 10,
        minimumGuaranteeFromOwnFunds: 4,
        inArrearsTolerance: 25,
        isInterestRecalculationEnabled: false,
      })
      expect(request).not.toHaveProperty('minimumGuaranteeFromGuarantor')
      expect(request).not.toHaveProperty('multiDisburseLoan')
    })

    it('runs Loan vs Securities with recalculation and no arrears tolerance', async () => {
      await renderWizard(SECURITIES)
      expect(
        screen.getByRole('heading', {
          name: 'Create Loan vs Securities / FD product',
        })
      ).toBeTruthy()
      fillIn('LAS')
      goTo(/^Settings/)
      expect(within(openStep()).queryByText('In arrears tolerance')).toBeNull()
      expect(checkbox('Recalculate interest')).toBeTruthy()
      expect(within(openStep()).queryByText(MANDATORY)).toBeNull()
      goTo(/^Review/)
      create()

      await waitFor(() =>
        expect(createLoanProductMock).toHaveBeenCalledTimes(1)
      )
      const request = createLoanProductMock.mock.calls[0][0]
      expect(request).toMatchObject({
        description: 'Loan vs Securities / FD Product',
        holdGuaranteeFunds: false,
        inArrearsTolerance: 50,
      })
      expect(request).not.toHaveProperty('mandatoryGuarantee')
    })
  }
)

describe(
  'LoanProductTemplateWizard for Home Loan and Mortgage Loan',
  { timeout: PAGE_TIMEOUT },
  () => {
    const HOME = '/products/loan-products/create/home-loan'
    const MORTGAGE = '/products/loan-products/create/mortgage-loan'

    beforeAll(() => {
      if (!i18next.hasResourceBundle('en-US', 'products')) {
        i18next.addResourceBundle('en-US', 'products', productsLocale)
      }
    })

    beforeEach(() => {
      retrieveTemplateMock.mockReset()
      retrieveTemplateMock.mockResolvedValue({ data: template })
      createLoanProductMock.mockReset()
      createLoanProductMock.mockResolvedValue({ data: { resourceId: 1 } })
    })

    afterEach(() => {
      cleanup()
    })

    const fillIn = (shortName: string) => {
      type('Loan product name', `${shortName} – React`)
      type('Short name', shortName)
      goTo(/^Terms/)
      type('Principal amount', '2500000')
      type('Nominal interest rate', '9')
    }

    const checkbox = (name: string) =>
      within(openStep()).getByRole('checkbox', { name })

    const TRANCHES = 'Allow multiple disbursements'
    const FULL_TERM = 'Allow full term for each tranche'
    const BALANCE = 'Maximum allowed outstanding balance'
    const DISALLOW = 'Disallow expected disbursements'
    const EQUAL_ERROR =
      "Fineract doesn't allow multiple disbursements with equal amortization"

    it('runs Home with its tranche settings, and sends them', async () => {
      await renderWizard(HOME)
      expect(
        screen.getByRole('heading', { name: 'Create Home Loan product' })
      ).toBeTruthy()
      fillIn('HOME')
      goTo(/^Settings/)
      expect(checkbox(TRANCHES).getAttribute('aria-checked')).toBe('true')
      expect(input(BALANCE).value).toBe('100000')

      fireEvent.click(checkbox('Equal amortization'))
      fireEvent.blur(checkbox(TRANCHES))
      expect(screen.getByText(EQUAL_ERROR)).toBeTruthy()
      fireEvent.click(checkbox('Equal amortization'))
      expect(screen.queryByText(EQUAL_ERROR)).toBeNull()

      type('Maximum number of tranches', '6')
      type(BALANCE, '5000000')
      fireEvent.click(checkbox(FULL_TERM))
      fireEvent.click(checkbox(DISALLOW))
      goTo(/^Review/)
      create()

      await waitFor(() =>
        expect(createLoanProductMock).toHaveBeenCalledTimes(1)
      )
      expect(createLoanProductMock.mock.calls[0][0]).toMatchObject({
        description: 'Home Loan Product',
        multiDisburseLoan: true,
        maxTrancheCount: 6,
        outstandingLoanBalance: 5000000,
        disallowExpectedDisbursements: false,
        allowFullTermForTranche: true,
      })
    })

    it('hides Mortgage’s tranche settings once tranches are off, and leaves them out', async () => {
      await renderWizard(MORTGAGE)
      expect(
        screen.getByRole('heading', {
          name: 'Create Mortgage Loan (LAP) product',
        })
      ).toBeTruthy()
      fillIn('LAP')
      goTo(/^Settings/)
      fireEvent.click(checkbox(TRANCHES))
      for (const label of [
        'Maximum number of tranches',
        FULL_TERM,
        BALANCE,
        DISALLOW,
      ]) {
        expect(within(openStep()).queryByText(label), label).toBeNull()
      }
      goTo(/^Review/)
      create()

      await waitFor(() =>
        expect(createLoanProductMock).toHaveBeenCalledTimes(1)
      )
      const request = createLoanProductMock.mock.calls[0][0]
      expect(request).toMatchObject({
        description: 'Mortgage Loan Product',
        multiDisburseLoan: false,
        disallowExpectedDisbursements: false,
        allowFullTermForTranche: false,
      })
      expect(request).not.toHaveProperty('maxTrancheCount')
      expect(request).not.toHaveProperty('outstandingLoanBalance')
    })
  }
)

describe('LoanProductTemplateWizard for JLG', { timeout: PAGE_TIMEOUT }, () => {
  const JLG = '/products/loan-products/create/jlg-loan'
  const STEP = /^Terms vary based on loan cycle/
  const OPTION = 'Terms vary based on loan cycle'
  const PRINCIPAL = 'Principal by loan cycle'

  beforeAll(() => {
    if (!i18next.hasResourceBundle('en-US', 'products')) {
      i18next.addResourceBundle('en-US', 'products', productsLocale)
    }
  })

  beforeEach(() => {
    retrieveTemplateMock.mockReset()
    retrieveTemplateMock.mockResolvedValue({ data: template })
    createLoanProductMock.mockReset()
    createLoanProductMock.mockResolvedValue({ data: { resourceId: 1 } })
  })

  afterEach(() => {
    cleanup()
  })

  const checkbox = (name: string) =>
    within(openStep()).getByRole('checkbox', { name })
  const press = (name: string) =>
    fireEvent.click(within(openStep()).getByRole('button', { name }))
  const cycleInput = (loan: string, column: string) =>
    within(openStep()).getByRole('spinbutton', {
      name: `${PRINCIPAL}, ${loan}, ${column}`,
    }) as HTMLInputElement
  const typeCycle = (loan: string, column: string, value: string) =>
    fireEvent.change(cycleInput(loan, column), { target: { value } })

  /** Every required field, and a principal for loan 2 and for later loans. */
  const fillIn = () => {
    type('Loan product name', 'JLG – React')
    type('Short name', 'JLG')
    goTo(/^Terms(?! vary)/)
    type('Principal amount', '10000')
    type('Nominal interest rate', '2')
    goTo(STEP)
    press(`Add loan cycle: ${PRINCIPAL}`)
    typeCycle('Loan 2', 'Minimum', '5000')
    typeCycle('Loan 2', 'Default', '10000')
    typeCycle('Loan 2', 'Maximum', '20000')
    typeCycle('Loan 3 onwards', 'Default', '20000')
  }

  const PRINCIPAL_ROWS = [
    {
      valueConditionType: 2,
      borrowerCycleNumber: 1,
      minValue: 5000,
      defaultValue: 10000,
      maxValue: 20000,
    },
    { valueConditionType: 3, borrowerCycleNumber: 1, defaultValue: 20000 },
  ]

  const sent = async () => {
    await waitFor(() => expect(createLoanProductMock).toHaveBeenCalledTimes(1))
    return createLoanProductMock.mock.calls[0][0]
  }

  it('collects the terms of each loan, reviews them and sends them', async () => {
    await renderWizard(JLG)
    expect(
      screen.getByRole('heading', { name: 'Create JLG Loan product' })
    ).toBeTruthy()
    expect(
      checkbox('Include in customer loan counter').getAttribute('aria-checked')
    ).toBe('true')

    fillIn()
    goTo(/^Review/)
    const review = screen.getByRole('region', { name: 'Review' })
    expect(
      within(review).getByText(
        'Loan 2: 10000 (5000–20000) · Loan 3 onwards: 20000'
      )
    ).toBeTruthy()
    expect(within(review).getAllByText('The same for every loan')).toHaveLength(
      2
    )
    create()

    expect(await sent()).toMatchObject({
      description: 'JLG Loan Product',
      includeInBorrowerCycle: true,
      useBorrowerCycle: true,
      principalVariationsForBorrowerCycle: PRINCIPAL_ROWS,
      numberOfRepaymentVariationsForBorrowerCycle: [],
      interestRateVariationsForBorrowerCycle: [],
    })
  })

  it('hides the step and sends no rows while the option is off, and brings the rows back with it', async () => {
    await renderWizard(JLG)
    fillIn()
    goTo(/^Terms(?! vary)/)
    fireEvent.click(checkbox(OPTION))
    expect(screen.queryByRole('button', { name: STEP })).toBeNull()

    fireEvent.click(checkbox(OPTION))
    goTo(STEP)
    expect(cycleInput('Loan 2', 'Default').value).toBe('10000')

    goTo(/^Terms(?! vary)/)
    fireEvent.click(checkbox(OPTION))
    goTo(/^Review/)
    create()

    expect(await sent()).toMatchObject({
      useBorrowerCycle: false,
      principalVariationsForBorrowerCycle: [],
    })
  })

  it('does not send a row with problems, and marks it', async () => {
    await renderWizard(JLG)
    fillIn()
    typeCycle('Loan 2', 'Maximum', '9000')
    goTo(/^Review/)
    create()

    const alert = await screen.findByRole('alert')
    expect(createLoanProductMock).not.toHaveBeenCalled()
    fireEvent.click(
      within(alert).getByRole('button', { name: `Go to ${OPTION}` })
    )

    expect(screen.getByText("Can't be less than the default")).toBeTruthy()
    expect(cycleInput('Loan 2', 'Maximum').getAttribute('aria-invalid')).toBe(
      'true'
    )
  })

  it('keeps Fineract’s refusal until a loan’s terms change', async () => {
    createLoanProductMock.mockRejectedValue({
      isAxiosError: true,
      response: {
        data: { errors: [{ defaultUserMessage: 'Refused by Fineract' }] },
      },
    })
    await renderWizard(JLG)
    fillIn()
    goTo(/^Review/)
    create()
    expect(await screen.findByText('Refused by Fineract')).toBeTruthy()

    goTo(STEP)
    typeCycle('Loan 3 onwards', 'Default', '30000')
    goTo(/^Review/)

    expect(screen.queryByText('Refused by Fineract')).toBeNull()
  })

  it('has neither the option nor the step on another template', async () => {
    await renderWizard(
      '/products/loan-products/create/personal-loan?step=terms'
    )

    expect(screen.queryByText(OPTION)).toBeNull()
  })
})
