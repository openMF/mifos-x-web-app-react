/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useReducer } from 'react'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import productsLocale from '@/locales/en-US/products.json'
import BorrowerCycleStep from '../BorrowerCycleStep'
import { cycleReducer, NO_CYCLES, type CycleTerm } from '../cycleModel'

const Step = ({
  terms,
  showErrors = false,
}: {
  terms?: readonly CycleTerm[]
  showErrors?: boolean
}) => {
  const [cycles, dispatch] = useReducer(cycleReducer, NO_CYCLES)
  return (
    <BorrowerCycleStep
      cycles={cycles}
      dispatch={dispatch}
      terms={terms}
      showErrors={showErrors}
    />
  )
}

const PRINCIPAL = 'Principal by loan cycle'

const list = (name = PRINCIPAL) => screen.getByRole('group', { name })
const loans = () =>
  within(list())
    .queryAllByRole('group')
    .map(group => group.getAttribute('aria-label'))
const press = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }))
const input = (loan: string, column: string) =>
  screen.getByRole('spinbutton', {
    name: `${PRINCIPAL}, ${loan}, ${column}`,
  }) as HTMLInputElement
const type = (loan: string, column: string, value: string) =>
  fireEvent.change(input(loan, column), { target: { value } })

describe('BorrowerCycleStep', () => {
  beforeAll(() => {
    if (!i18next.hasResourceBundle('en-US', 'products')) {
      i18next.addResourceBundle('en-US', 'products', productsLocale)
    }
  })

  afterEach(() => {
    cleanup()
  })

  it('starts with three empty lists', () => {
    render(<Step />)

    expect(
      screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)
    ).toEqual([
      PRINCIPAL,
      'Number of repayments by loan cycle',
      'Nominal interest rate by loan cycle',
    ])
    expect(
      screen.getAllByText('Every loan uses the normal terms.')
    ).toHaveLength(3)
    expect(screen.queryByRole('spinbutton')).toBeNull()
  })

  // Fineract's cycle 1 is the borrower's second loan
  it('names the loans by their place, from the second, as rows come and go', () => {
    render(<Step />)

    press(`Add loan cycle: ${PRINCIPAL}`)
    expect(loans()).toEqual(['Loan 2', 'Loan 3 onwards'])

    press(`Add loan cycle: ${PRINCIPAL}`)
    expect(loans()).toEqual(['Loan 2', 'Loan 3', 'Loan 4 onwards'])

    type('Loan 2', 'Default', '100')
    type('Loan 3', 'Default', '200')
    type('Loan 4 onwards', 'Default', '300')
    press(`Remove Loan 3: ${PRINCIPAL}`)

    expect(loans()).toEqual(['Loan 2', 'Loan 3 onwards'])
    expect(input('Loan 2', 'Default').value).toBe('100')
    expect(input('Loan 3 onwards', 'Default').value).toBe('300')
    expect(
      within(list()).getByText(`${PRINCIPAL}: Loan 3 removed`)
    ).toBeTruthy()
  })

  it('offers no single removal for the last two rows, only Clear', () => {
    render(<Step />)
    press(`Add loan cycle: ${PRINCIPAL}`)

    expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull()

    press(`Clear: ${PRINCIPAL}`)

    expect(loans()).toEqual([])
    expect(screen.queryByRole('button', { name: /^Clear/ })).toBeNull()
  })

  it('moves focus to the new row, and to Add once a row or list is gone', () => {
    render(<Step />)
    const add = screen.getByRole('button', {
      name: `Add loan cycle: ${PRINCIPAL}`,
    })

    fireEvent.click(add)
    expect(document.activeElement).toBe(input('Loan 2', 'Minimum'))

    fireEvent.click(add)
    expect(document.activeElement).toBe(input('Loan 4 onwards', 'Minimum'))

    press(`Remove Loan 4 onwards: ${PRINCIPAL}`)
    expect(document.activeElement).toBe(add)

    input('Loan 2', 'Default').focus()
    press(`Clear: ${PRINCIPAL}`)
    expect(document.activeElement).toBe(add)
  })

  it('keeps focus in a value until a button’s click is done, so no error moves the button away', () => {
    render(<Step />)
    press(`Add loan cycle: ${PRINCIPAL}`)
    press(`Add loan cycle: ${PRINCIPAL}`)

    for (const name of [
      /^Add loan cycle: Pri/,
      /^Clear: Pri/,
      /^Remove Loan 3/,
    ]) {
      // false: the press was kept from moving focus
      expect(fireEvent.mouseDown(screen.getByRole('button', { name }))).toBe(
        false
      )
    }
  })

  it('shows a value’s error once it loses focus, tied to its input', () => {
    render(<Step />)
    press(`Add loan cycle: ${PRINCIPAL}`)
    const typical = input('Loan 2', 'Default')

    expect(typical.getAttribute('aria-required')).toBe('true')
    expect(typical.getAttribute('aria-invalid')).toBeNull()

    fireEvent.blur(typical)

    const error = screen.getByText('This field is required')
    expect(typical.getAttribute('aria-invalid')).toBe('true')
    expect(typical.getAttribute('aria-describedby')).toBe(error.id)
  })

  it('shows every error when told to', () => {
    render(<Step showErrors />)
    press(`Add loan cycle: ${PRINCIPAL}`)

    expect(screen.getAllByText('This field is required')).toHaveLength(2)
  })

  it.each([
    ['Minimum', '200', "Can't be more than the default"],
    ['Maximum', '50', "Can't be less than the default"],
    ['Minimum', '0', 'Must be at least 1'],
    ['Maximum', '10000000000000', 'Must be at most 9999999999999'],
    ['Maximum', '200.1234567', 'Up to 6 decimal places'],
    ['Maximum', '9000000000000.9999', 'Too many digits to be saved exactly'],
  ])('says what is wrong with a %s of %s', (column, value, message) => {
    render(<Step />)
    press(`Add loan cycle: ${PRINCIPAL}`)
    type('Loan 2', 'Default', '100')
    type('Loan 2', column, value)
    fireEvent.blur(input('Loan 2', column))

    expect(screen.getByText(message)).toBeTruthy()
  })

  it.each([
    ['Number of repayments by loan cycle', '12.5', 'Must be a whole number'],
    [
      'Nominal interest rate by loan cycle',
      '0',
      'Must be more than 0. Leave blank for no limit',
    ],
  ])('says what is wrong with a maximum in %s', (name, value, message) => {
    render(<Step />)
    press(`Add loan cycle: ${name}`)
    const maximum = screen.getByRole('spinbutton', {
      name: `${name}, Loan 2, Maximum`,
    })
    fireEvent.change(maximum, { target: { value } })
    fireEvent.blur(maximum)

    expect(screen.getByText(message)).toBeTruthy()
  })

  it('shows only the lists the product varies', () => {
    render(<Step terms={['principal', 'numberOfRepayments']} />)

    expect(
      screen.queryByRole('group', {
        name: 'Nominal interest rate by loan cycle',
      })
    ).toBeNull()
    expect(list()).toBeTruthy()
  })
})
