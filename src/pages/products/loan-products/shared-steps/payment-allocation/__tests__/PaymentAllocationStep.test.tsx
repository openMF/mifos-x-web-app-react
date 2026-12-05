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
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { useReducer } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import productsLocale from '@/locales/en-US/products.json'
// The allocation options a Fineract sandbox sends with the loan product template
import template from '../../../__tests__/fixtures/loanProductTemplate.json'
import { allocationReducer, initialAllocations } from '../allocationModel'

// A native select stands in for the Radix one, as in the other page tests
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
    selectOptions: { id: string; name: string }[]
  }) => (
    <select
      aria-label={selectLabel}
      value={selectValue}
      onChange={event => selectOnChange(event.target.value)}
    >
      {selectOptions.map(option => (
        <option key={option.id} value={option.id}>
          {option.name}
        </option>
      ))}
    </select>
  ),
}))

import PaymentAllocationStep from '../PaymentAllocationStep'

const Step = ({ processingType }: { processingType?: string }) => {
  const [allocations, dispatch] = useReducer(
    allocationReducer,
    template,
    initialAllocations
  )
  return (
    <PaymentAllocationStep
      template={template}
      allocations={allocations}
      dispatch={dispatch}
      processingType={processingType}
    />
  )
}

/** The rule names of an allocation's table, in order. */
const rules = (table: HTMLElement) =>
  within(table)
    .getAllByRole('row')
    .slice(1)
    .map(row => within(row).getAllByRole('cell')[2].textContent)

const addType = (name: string) => {
  fireEvent.keyDown(
    screen.getByRole('combobox', { name: 'Add a transaction type' }),
    { key: 'Enter' }
  )
  fireEvent.click(screen.getByRole('option', { name }))
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
}

describe('PaymentAllocationStep', () => {
  beforeAll(() => {
    if (!i18next.hasResourceBundle('en-US', 'products')) {
      i18next.addResourceBundle('en-US', 'products', productsLocale)
    }
    // Radix Select uses browser features jsdom lacks
    Element.prototype.scrollIntoView = () => undefined
    Element.prototype.hasPointerCapture = () => false
    Element.prototype.releasePointerCapture = () => undefined
  })

  afterEach(() => {
    cleanup()
  })

  it('opens the Default allocation with its 12 rules, which cannot be removed', () => {
    render(<Step />)

    const [table] = screen.getAllByRole('table')
    expect(rules(table)).toHaveLength(12)
    expect(rules(table).slice(0, 2)).toEqual([
      'Past due penalty',
      'Past due fee',
    ])
    expect(within(table).getAllByText('Past due')).toHaveLength(4)
    expect(screen.queryByRole('button', { name: 'Remove Default' })).toBeNull()
  })

  it('moves a rule with the arrows and announces it', () => {
    render(<Step />)

    fireEvent.click(
      screen.getByRole('button', { name: 'Move Past due penalty down' })
    )

    const [table] = screen.getAllByRole('table')
    expect(rules(table).slice(0, 2)).toEqual([
      'Past due fee',
      'Past due penalty',
    ])
    expect(screen.getByText('Past due penalty moved to 2 of 12')).toBeTruthy()
  })

  it('does nothing past the ends', () => {
    render(<Step />)

    const up = screen.getByRole('button', { name: 'Move Past due penalty up' })
    expect(up.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(up)

    expect(rules(screen.getAllByRole('table')[0])[0]).toBe('Past due penalty')
  })

  it('warns when a rule leaves its due type under Horizontal processing', () => {
    render(<Step processingType="HORIZONTAL" />)
    expect(screen.queryByRole('alert')).toBeNull()

    // Past due interest down into the due rules
    fireEvent.click(
      screen.getByRole('button', { name: 'Move Past due interest down' })
    )

    expect(screen.getByRole('alert').textContent).toContain(
      'Default: with Horizontal processing, keep the past due, due and in advance rules together.'
    )
  })

  it('allows mixing due types under Vertical processing', () => {
    render(<Step processingType="VERTICAL" />)

    fireEvent.click(
      screen.getByRole('button', { name: 'Move Past due interest down' })
    )

    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('adds and removes a payment transaction type', () => {
    render(<Step />)

    addType('Repayment')

    expect(screen.getAllByRole('table')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Remove Repayment' }))
    expect(screen.getAllByRole('table')).toHaveLength(1)
  })

  it('sets a chargeback to principal only, which has no order', () => {
    render(<Step />)

    addType('Chargeback')
    const [, chargeback] = screen.getAllByRole('table')
    expect(rules(chargeback)).toEqual([
      'Penalty',
      'Fee',
      'Principal',
      'Interest',
    ])

    fireEvent.click(screen.getByRole('radio', { name: 'Principal only' }))

    expect(screen.getAllByRole('table')).toHaveLength(1)
    expect(
      screen.getByText(
        'With Principal only, the whole amount goes to principal, so there is no order to set.'
      )
    ).toBeTruthy()
  })

  it('shows the chosen future installment rule in the header', () => {
    render(<Step />)

    fireEvent.change(
      screen.getByRole('combobox', {
        name: 'Future installment allocation rule',
      }),
      { target: { value: 'LAST_INSTALLMENT' } }
    )

    expect(
      screen.getByRole('button', { name: /Default\s*Last installment/ })
    ).toBeTruthy()
  })
})
