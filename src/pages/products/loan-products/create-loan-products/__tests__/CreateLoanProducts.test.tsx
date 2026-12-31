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
import { MemoryRouter, Route, Routes } from 'react-router-dom'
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
import template from '../../__tests__/fixtures/loanProductTemplate.json'

const { createLoanProductMock } = vi.hoisted(() => ({
  createLoanProductMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  LoanProductsApi: class {
    retrieveTemplate11 = vi.fn().mockResolvedValue({ data: template })
    createLoanProduct = createLoanProductMock
  },
}))

// A native select stands in for the Radix one, as in the other page tests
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
    selectOptions: { id: string | number; name: string }[]
    disabled?: boolean
  }) => (
    <select
      aria-label={selectLabel}
      value={selectValue}
      disabled={disabled}
      onChange={event => selectOnChange(event.target.value)}
    >
      <option value="" />
      {selectOptions.map(option => (
        <option key={option.id} value={option.id}>
          {option.name}
        </option>
      ))}
    </select>
  ),
}))

import CreateLoanProducts from '../CreateLoanProducts'

const ADVANCED = 'advanced-payment-allocation-strategy'
// Going through all seven steps renders the whole classic form each time
const WALK_TIMEOUT = 40_000

const renderPage = async () => {
  render(
    <MemoryRouter initialEntries={['/products/loan-products/create/classic']}>
      <Routes>
        <Route
          path="/products/loan-products/create/classic"
          element={<CreateLoanProducts />}
        />
        <Route path="/products/loan-products" element={<p>List</p>} />
      </Routes>
    </MemoryRouter>
  )
  await screen.findByRole('heading', { name: 'Create Loan Product' })
}

const select = (name: string) =>
  screen.getByRole('combobox', { name }) as HTMLSelectElement

const stepHeaders = () =>
  screen
    .getAllByRole('button', { name: /^LOAN PRODUCT :/ })
    .map(button => button.textContent?.replace('LOAN PRODUCT : ', ''))

/**
 * Goes through every step, then submits. Each step has its own footer, and
 * every footer shows Next until the last step is reached, then Submit.
 */
const walkToLastStep = () => {
  const defaultRate = screen.queryByLabelText(
    'Default*'
  ) as HTMLInputElement | null
  if (defaultRate && defaultRate.value === '') {
    fireEvent.change(defaultRate, { target: { value: '10' } })
  }
  // Exact name: "Default · Next installment" is a button too. Capped, so a
  // step whose validation blocks fails the test instead of looping
  for (let step = 0; step < 10; step++) {
    const [next] = screen.queryAllByRole('button', { name: 'Next' })
    if (!next) break
    fireEvent.click(next)
  }
}

const submitAll = async () => {
  walkToLastStep()
  fireEvent.click(screen.getAllByRole('button', { name: 'Submit' })[0])
  await waitFor(() => expect(createLoanProductMock).toHaveBeenCalledTimes(1))
  return createLoanProductMock.mock.calls[0][0]
}

describe('CreateLoanProducts schedule type and payment allocation', () => {
  beforeAll(() => {
    if (!i18next.hasResourceBundle('en-US', 'products')) {
      i18next.addResourceBundle('en-US', 'products', productsLocale)
    }
  })

  beforeEach(() => {
    createLoanProductMock.mockReset()
    createLoanProductMock.mockResolvedValue({ data: { resourceId: 1 } })
  })

  afterEach(() => {
    cleanup()
  })

  it("starts on the template's Cumulative schedule, without the advanced strategy", async () => {
    await renderPage()

    expect(select('Loan Schedule Type*').value).toBe('CUMULATIVE')
    const strategies = Array.from(select('Repayment Strategy*').options).map(
      option => option.value
    )
    expect(strategies).not.toContain(ADVANCED)
    expect(
      screen.queryByRole('combobox', { name: 'Loan Schedule Processing Type' })
    ).toBeNull()
    expect(stepHeaders()).not.toContain('PAYMENT ALLOCATION')
  })

  it('a Progressive schedule locks the advanced strategy and adds the Payment Allocation step', async () => {
    await renderPage()

    fireEvent.change(select('Loan Schedule Type*'), {
      target: { value: 'PROGRESSIVE' },
    })

    expect(select('Repayment Strategy*').value).toBe(ADVANCED)
    expect(select('Repayment Strategy*').disabled).toBe(true)
    expect(
      screen.getByText(
        'Progressive schedules use the advanced payment allocation strategy.'
      )
    ).toBeTruthy()
    expect(select('Loan Schedule Processing Type').value).toBe('HORIZONTAL')
    expect(stepHeaders()).toEqual([
      'DETAILS',
      'CURRENCY',
      'SETTINGS',
      'PAYMENT ALLOCATION',
      'TERMS',
      'CHARGES',
      'ACCOUNTING',
    ])
  })

  it(
    'submits the allocations with a Progressive product',
    async () => {
      await renderPage()
      fireEvent.change(select('Loan Schedule Type*'), {
        target: { value: 'PROGRESSIVE' },
      })

      const payload = await submitAll()

      expect(payload).toMatchObject({
        loanScheduleType: 'PROGRESSIVE',
        transactionProcessingStrategyCode: ADVANCED,
        loanScheduleProcessingType: 'HORIZONTAL',
        creditAllocation: [],
      })
      expect(payload.paymentAllocation).toHaveLength(1)
      expect(payload.paymentAllocation[0]).toMatchObject({
        transactionType: 'DEFAULT',
        futureInstallmentAllocationRule: 'NEXT_INSTALLMENT',
      })
      expect(payload.paymentAllocation[0].paymentAllocationOrder).toHaveLength(
        12
      )
    },
    WALK_TIMEOUT
  )

  it(
    'submits neither allocations nor a processing type with a Cumulative product',
    async () => {
      await renderPage()
      fireEvent.change(select('Repayment Strategy*'), {
        target: { value: 'mifos-standard-strategy' },
      })

      const payload = await submitAll()

      expect(payload).toMatchObject({
        loanScheduleType: 'CUMULATIVE',
        transactionProcessingStrategyCode: 'mifos-standard-strategy',
      })
      expect(payload).not.toHaveProperty('paymentAllocation')
      expect(payload).not.toHaveProperty('creditAllocation')
      expect(payload).not.toHaveProperty('loanScheduleProcessingType')
    },
    WALK_TIMEOUT
  )

  it(
    'does not submit an allocation that a later processing type change broke',
    async () => {
      await renderPage()
      fireEvent.change(select('Loan Schedule Type*'), {
        target: { value: 'PROGRESSIVE' },
      })
      fireEvent.change(select('Loan Schedule Processing Type'), {
        target: { value: 'VERTICAL' },
      })
      // Mixed due types, which Vertical processing allows
      fireEvent.click(
        screen.getByRole('button', { name: 'Move Past due interest down' })
      )
      walkToLastStep()
      fireEvent.change(select('Loan Schedule Processing Type'), {
        target: { value: 'HORIZONTAL' },
      })

      // Jump over Payment Allocation to the last step, as done headers allow
      fireEvent.click(
        screen.getByRole('button', { name: /^LOAN PRODUCT :\s*ACCOUNTING$/ })
      )
      fireEvent.click(screen.getAllByRole('button', { name: 'Submit' })[0])

      expect(createLoanProductMock).not.toHaveBeenCalled()
      expect(
        screen.getAllByText(/with Horizontal processing/).length
      ).toBeGreaterThan(0)
      expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull()
    },
    WALK_TIMEOUT
  )

  it(
    'associates inline interest rate errors with their inputs via ARIA attributes',
    async () => {
      await renderPage()
      fireEvent.click(
        screen.getByRole('button', { name: /^LOAN PRODUCT :\s*TERMS$/ })
      )

      const minInput = screen.getByLabelText('Minimum')
      const defaultInput = screen.getByLabelText('Default*')
      const maxInput = screen.getByLabelText('Maximum')

      fireEvent.change(minInput, { target: { value: '-1' } })
      fireEvent.change(defaultInput, { target: { value: '0' } })
      fireEvent.change(maxInput, { target: { value: '-2' } })

      for (const [input, errorId] of [
        [minInput, 'minInterestRatePerPeriod-error'],
        [defaultInput, 'interestRatePerPeriod-error'],
        [maxInput, 'maxInterestRatePerPeriod-error'],
      ] as const) {
        expect(input.getAttribute('aria-invalid')).toBe('true')
        expect(input.getAttribute('aria-describedby')).toBe(errorId)
        expect(document.getElementById(errorId)?.textContent).toBeTruthy()
      }
    },
    WALK_TIMEOUT
  )

  it(
    'strips stale nominal interest rates when linked to floating interest rates',
    async () => {
      await renderPage()
      fireEvent.change(screen.getByLabelText('Minimum'), {
        target: { value: '15' },
      })
      fireEvent.change(screen.getByLabelText('Default*'), {
        target: { value: '10' },
      })
      fireEvent.change(screen.getByLabelText('Maximum'), {
        target: { value: '5' },
      })
      fireEvent.click(
        screen.getByLabelText('Is Linked to floating interest rates?')
      )

      const payload = await submitAll()

      expect(payload.isLinkedToFloatingInterestRates).toBe(true)
      expect(payload).not.toHaveProperty('minInterestRatePerPeriod')
      expect(payload).not.toHaveProperty('interestRatePerPeriod')
      expect(payload).not.toHaveProperty('maxInterestRatePerPeriod')
      expect(payload).not.toHaveProperty('isZeroInterest')
    },
    WALK_TIMEOUT
  )

  it(
    'blocks jumping forward from TERMS to a completed step when default rate is set to 0',
    async () => {
      await renderPage()
      walkToLastStep()
      fireEvent.click(
        screen.getByRole('button', { name: /^LOAN PRODUCT :\s*TERMS$/ })
      )
      fireEvent.change(screen.getByLabelText('Default*'), {
        target: { value: '0' },
      })
      fireEvent.click(
        screen.getByRole('button', { name: /^LOAN PRODUCT :\s*CHARGES$/ })
      )

      expect(
        screen.getAllByText(
          'Default nominal interest rate must be greater than 0.'
        ).length
      ).toBeGreaterThan(0)
      expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull()
    },
    WALK_TIMEOUT
  )
})

describe('CreateLoanProducts terms that vary by loan cycle', () => {
  const OPTION = 'Terms vary based on loan cycle'
  const PRINCIPAL = 'Principal by loan cycle'
  const RATE = 'Nominal interest rate by loan cycle'

  beforeAll(() => {
    if (!i18next.hasResourceBundle('en-US', 'products')) {
      i18next.addResourceBundle('en-US', 'products', productsLocale)
    }
  })

  beforeEach(() => {
    createLoanProductMock.mockReset()
    createLoanProductMock.mockResolvedValue({ data: { resourceId: 1 } })
  })

  afterEach(() => {
    cleanup()
  })

  const list = (name: string) => screen.queryByRole('group', { name })
  const tick = (name: string) =>
    fireEvent.click(screen.getByRole('checkbox', { name }))
  /** Two loans in a list, with these defaults. */
  const addLoans = (name: string, defaults: [string, string]) => {
    fireEvent.click(
      screen.getByRole('button', { name: `Add loan cycle: ${name}` })
    )
    for (const [index, loan] of ['Loan 2', 'Loan 3 onwards'].entries()) {
      typeDefault(name, loan, defaults[index])
    }
  }
  const typeDefault = (name: string, loan: string, value: string) =>
    fireEvent.change(
      screen.getByRole('spinbutton', { name: `${name}, ${loan}, Default` }),
      { target: { value } }
    )
  const rows = (first: number, later: number) => [
    { valueConditionType: 2, borrowerCycleNumber: 1, defaultValue: first },
    { valueConditionType: 3, borrowerCycleNumber: 1, defaultValue: later },
  ]

  it(
    'shows the lists only once ticked, and sends their rows',
    async () => {
      await renderPage()
      expect(list(PRINCIPAL)).toBeNull()

      tick(OPTION)
      addLoans(PRINCIPAL, ['100', '200'])
      addLoans(RATE, ['12', '10'])

      expect(await submitAll()).toMatchObject({
        useBorrowerCycle: true,
        principalVariationsForBorrowerCycle: rows(100, 200),
        numberOfRepaymentVariationsForBorrowerCycle: [],
        interestRateVariationsForBorrowerCycle: rows(12, 10),
      })
    },
    WALK_TIMEOUT
  )

  it(
    'sends empty lists once unticked, and is not held up by their rows',
    async () => {
      await renderPage()
      tick(OPTION)
      addLoans(PRINCIPAL, ['100', ''])
      tick(OPTION)

      expect(await submitAll()).toMatchObject({
        useBorrowerCycle: false,
        principalVariationsForBorrowerCycle: [],
        numberOfRepaymentVariationsForBorrowerCycle: [],
        interestRateVariationsForBorrowerCycle: [],
      })
    },
    WALK_TIMEOUT
  )

  it(
    'stops at Terms for a row with a problem, naming it and marking every one',
    async () => {
      await renderPage()
      tick(OPTION)
      addLoans(PRINCIPAL, ['100', ''])
      addLoans(RATE, ['', '10'])

      walkToLastStep()

      expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull()
      expect(
        screen.getAllByText(
          `${PRINCIPAL}, Loan 3 onwards, Default: This field is required`
        ).length
      ).toBeGreaterThan(0)
      expect(screen.getAllByText('This field is required')).toHaveLength(2)

      typeDefault(PRINCIPAL, 'Loan 3 onwards', '200')
      typeDefault(RATE, 'Loan 2', '12')

      expect((await submitAll()).principalVariationsForBorrowerCycle).toEqual(
        rows(100, 200)
      )
    },
    WALK_TIMEOUT
  )

  it.each(['Is Zero Interest Rate?', 'Is Linked to floating interest rates?'])(
    'leaves the interest rate list out for "%s"',
    async rateOption => {
      await renderPage()
      tick(OPTION)
      addLoans(PRINCIPAL, ['100', '200'])
      // A row left behind, with a problem, that must not count
      addLoans(RATE, ['12', ''])

      tick(rateOption)
      expect(list(RATE)).toBeNull()
      expect(list(PRINCIPAL)).toBeTruthy()

      expect(await submitAll()).toMatchObject({
        principalVariationsForBorrowerCycle: rows(100, 200),
        interestRateVariationsForBorrowerCycle: [],
      })
    },
    WALK_TIMEOUT
  )
})
