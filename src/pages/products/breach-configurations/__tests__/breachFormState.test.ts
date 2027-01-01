/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import {
  breachPayload,
  emptyBreachForm,
  formFromBreach,
  validateBreach,
} from '../breachFormState'

const valid = {
  name: 'Weekly breach',
  breachFrequency: '2',
  breachFrequencyType: 'WEEKS',
  breachAmountCalculationType: 'PERCENTAGE',
  breachAmount: '12.5',
}

describe('validateBreach', () => {
  it('requires every field', () => {
    expect(validateBreach(emptyBreachForm)).toEqual({
      name: 'required',
      breachFrequency: 'required',
      breachFrequencyType: 'required',
      breachAmountCalculationType: 'required',
      breachAmount: 'required',
    })
    expect(validateBreach({ ...valid, name: '   ' })).toEqual({
      name: 'required',
    })
  })

  it('accepts a complete form', () => {
    expect(validateBreach(valid)).toEqual({})
  })

  it('limits the name to 100 characters', () => {
    expect(validateBreach({ ...valid, name: 'a'.repeat(100) })).toEqual({})
    expect(validateBreach({ ...valid, name: 'a'.repeat(101) })).toEqual({
      name: 'nameTooLong',
    })
  })

  it.each(['0', '-1', '1.5', '1e3', '2147483648'])(
    'refuses %s as a frequency',
    breachFrequency => {
      expect(validateBreach({ ...valid, breachFrequency })).toEqual({
        breachFrequency: 'wholeNumber',
      })
    }
  )

  it.each(['0', '0.009', '-5', '1.1234567', '12345678901234', '1e3'])(
    'refuses %s as an amount',
    breachAmount => {
      expect(validateBreach({ ...valid, breachAmount })).toEqual({
        breachAmount: 'amount',
      })
    }
  )

  it.each(['0.01', '1234567890123', '0.123456'])(
    'accepts %s as an amount',
    breachAmount => {
      expect(validateBreach({ ...valid, breachAmount })).toEqual({})
    }
  )
})

describe('breachPayload', () => {
  it('sends only the keys Fineract accepts, the amount as typed', () => {
    expect(breachPayload({ ...valid, name: ' Weekly breach ' })).toEqual({
      name: 'Weekly breach',
      breachFrequency: 2,
      breachFrequencyType: 'WEEKS',
      breachAmountCalculationType: 'PERCENTAGE',
      breachAmount: '12.5',
    })
  })

  it('keeps every digit of an amount too long for a number', () => {
    const breachAmount = '9999999999999.999999'
    expect(validateBreach({ ...valid, breachAmount })).toEqual({})
    expect(breachPayload({ ...valid, breachAmount }).breachAmount).toBe(
      breachAmount
    )
  })

  it('sends a loaded breach back unchanged', () => {
    const form = formFromBreach({
      id: 4,
      name: 'Weekly breach',
      breachFrequency: 2,
      breachFrequencyType: { id: 'WEEKS', code: 'WEEKS', value: 'Weeks' },
      breachAmountCalculationType: {
        id: 'PERCENTAGE',
        code: 'PERCENTAGE',
        value: 'Percentage',
      },
      breachAmount: '12.5',
    })
    expect(form).toEqual(valid)
  })
})
