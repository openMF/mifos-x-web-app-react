/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'

import {
  applyChange,
  buildRequest,
  dropMissingSelections,
  INITIAL_FORM,
  templateParams,
  validateForm,
  visibleFields,
  type StandingInstructionForm,
} from './standing-instruction-form'

const own = { officeId: '7', clientId: '42' }

const filled: StandingInstructionForm = {
  name: '  Rent  ',
  transferType: '1',
  priority: '3',
  status: '2',
  fromAccountType: '2',
  fromAccountId: '11',
  destination: '2',
  toOfficeId: '8',
  toClientId: '43',
  toAccountType: '2',
  toAccountId: '12',
  instructionType: '1',
  amount: '10.50',
  validFrom: '2026-12-01',
  validTill: '2027-12-31',
  recurrenceType: '1',
  recurrenceInterval: '4',
  recurrenceFrequency: '2',
  recurrenceOnMonthDay: '2027-01-05',
}

describe('applyChange', () => {
  it.each([
    ['fromAccountType', '1', ['fromAccountId']],
    ['fromAccountId', '13', ['toAccountId']],
    ['toOfficeId', '9', ['toClientId', 'toAccountId']],
    ['toClientId', '44', ['toAccountId']],
    ['toAccountType', '1', ['toAccountId']],
  ] as const)('clears what depends on %s', (field, value, cleared) => {
    const next = applyChange(filled, field, value, own)

    const expected: Record<string, string> = { ...filled, [field]: value }
    for (const name of cleared) expected[name] = ''
    expect(next).toEqual(expected)
  })

  it('fills the office and client for the own account destination', () => {
    const next = applyChange(filled, 'destination', '1', own)

    expect(next).toEqual({
      ...filled,
      destination: '1',
      toOfficeId: '7',
      toClientId: '42',
      toAccountId: '',
    })
  })

  it('clears the office and client for the other destination', () => {
    const next = applyChange(
      { ...filled, destination: '1' },
      'destination',
      '2',
      own
    )

    expect(next).toEqual({
      ...filled,
      destination: '2',
      toOfficeId: '',
      toClientId: '',
      toAccountId: '',
    })
  })

  it('leaves selections alone when the value does not change', () => {
    expect(applyChange(filled, 'fromAccountType', '2', own)).toEqual(filled)
  })
})

describe('applyChange to a savings target', () => {
  const loanTarget = { ...filled, toAccountType: '1' }

  it('clears the choices a savings account cannot take', () => {
    const next = applyChange(
      { ...loanTarget, instructionType: '2', recurrenceType: '2' },
      'toAccountType',
      '2',
      own
    )

    expect(next.instructionType).toBe('')
    expect(next.recurrenceType).toBe('')
  })

  it('keeps a fixed periodic transfer', () => {
    const next = applyChange(loanTarget, 'toAccountType', '2', own)

    expect(next.instructionType).toBe('1')
    expect(next.recurrenceType).toBe('1')
  })
})

describe('dropMissingSelections', () => {
  const template = {
    fromAccountTypeOptions: [{ id: 2 }],
    fromAccountOptions: [{ id: 11 }],
    toOfficeOptions: [{ id: 8 }],
    toClientOptions: [{ id: 43 }],
    toAccountTypeOptions: [{ id: 2 }],
    toAccountOptions: [{ id: 12 }],
  }

  it('returns the same form when every selection is still offered', () => {
    expect(dropMissingSelections(filled, template)).toBe(filled)
  })

  it('drops selections the server no longer offers', () => {
    const next = dropMissingSelections(filled, {
      ...template,
      toAccountTypeOptions: [{ id: 1 }],
      toAccountOptions: undefined,
    })

    expect(next).toEqual({ ...filled, toAccountType: '', toAccountId: '' })
  })

  it.each([
    [
      'office',
      { toOfficeOptions: [{ id: 9 }] },
      ['toOfficeId', 'toClientId', 'toAccountId'],
    ],
    [
      'beneficiary',
      { toClientOptions: [{ id: 44 }] },
      ['toClientId', 'toAccountId'],
    ],
  ])('drops a to %s that is gone', (_case, changed, cleared) => {
    const next = dropMissingSelections(filled, { ...template, ...changed })

    const expected: Record<string, string> = { ...filled }
    for (const field of cleared) expected[field] = ''
    expect(next).toEqual(expected)
  })

  it('drops the account along with a from account type that is gone', () => {
    const next = dropMissingSelections(
      { ...filled, fromAccountType: '1' },
      template
    )

    expect(next.fromAccountType).toBe('')
    expect(next.fromAccountId).toBe('')
  })

  it('keeps the types when the server sends no type lists', () => {
    const next = dropMissingSelections(filled, {})

    expect(next.fromAccountType).toBe('2')
    expect(next.toOfficeId).toBe('8')
    expect(next.fromAccountId).toBe('')
    expect(next.toAccountId).toBe('')
  })
})

describe('visibleFields', () => {
  it.each([
    [{}, { amount: true, interval: true, monthDay: true }],
    [
      { recurrenceFrequency: '3' },
      { amount: true, interval: true, monthDay: true },
    ],
    [
      { recurrenceFrequency: '1' },
      { amount: true, interval: true, monthDay: false },
    ],
    [
      { recurrenceType: '2' },
      { amount: true, interval: false, monthDay: false },
    ],
    [
      { instructionType: '2' },
      { amount: false, interval: true, monthDay: true },
    ],
  ])('for %o', (change, expected) => {
    expect(visibleFields({ ...filled, ...change })).toEqual(expected)
  })
})

describe('validateForm', () => {
  it('accepts a complete form', () => {
    expect(validateForm(filled)).toEqual({})
  })

  it('asks for every shown field of an empty form', () => {
    const errors = validateForm(INITIAL_FORM)

    expect(Object.keys(errors).sort()).toEqual(
      [
        'name',
        'transferType',
        'priority',
        'status',
        'fromAccountId',
        'destination',
        'toOfficeId',
        'toClientId',
        'toAccountType',
        'toAccountId',
        'instructionType',
        'validFrom',
        'validTill',
        'recurrenceType',
      ].sort()
    )
    expect(new Set(Object.values(errors))).toEqual(new Set(['required']))
  })

  it('treats a name of spaces as empty', () => {
    expect(validateForm({ ...filled, name: '   ' }).name).toBe('required')
  })

  it('does not ask for hidden fields', () => {
    const errors = validateForm({
      ...filled,
      instructionType: '2',
      amount: '',
      recurrenceType: '2',
      recurrenceInterval: '',
      recurrenceFrequency: '',
      recurrenceOnMonthDay: '',
    })

    expect(errors).toEqual({})
  })

  it.each(['0', '-1'])('refuses the amount %s', amount => {
    expect(validateForm({ ...filled, amount }).amount).toBe('positiveAmount')
  })

  it.each(['0', '1.5', '-2', '1e2'])('refuses the interval %s', interval => {
    const errors = validateForm({ ...filled, recurrenceInterval: interval })

    expect(errors.recurrenceInterval).toBe('wholeNumber')
  })

  it.each([
    ['validFrom', '1999-12-31', 'dateRange'],
    ['validFrom', '2000-01-01', undefined],
    ['validTill', '2100-01-01', undefined],
    ['validTill', '2100-01-02', 'dateRange'],
    // sorts before the upper limit as a string
    ['validFrom', '20000-01-01', 'dateRange'],
    ['validTill', '20000-01-01', 'dateRange'],
  ] as const)('checks the limit of %s at %s', (field, value, expected) => {
    expect(validateForm({ ...filled, [field]: value })[field]).toBe(expected)
  })

  it('refuses a valid to before valid from', () => {
    const errors = validateForm({ ...filled, validTill: '2026-11-30' })

    expect(errors.validTill).toBe('endBeforeStart')
  })

  it('accepts a valid to on the same day', () => {
    expect(validateForm({ ...filled, validTill: '2026-12-01' })).toEqual({})
  })
})

describe('buildRequest', () => {
  const sent = {
    name: 'Rent',
    transferType: '1',
    priority: '3',
    status: '2',
    fromOfficeId: '7',
    fromClientId: '42',
    fromAccountType: '2',
    fromAccountId: '11',
    toOfficeId: '8',
    toClientId: '43',
    toAccountType: '2',
    toAccountId: '12',
    instructionType: '1',
    amount: '10.50',
    validFrom: '01 December 2026',
    validTill: '31 December 2027',
    recurrenceType: '1',
    recurrenceInterval: '4',
    recurrenceFrequency: '2',
    recurrenceOnMonthDay: '05 January',
    locale: 'en',
    dateFormat: 'dd MMMM yyyy',
    monthDayFormat: 'dd MMMM',
  }

  it('sends each value in its own field', () => {
    expect(buildRequest(filled, own)).toStrictEqual(sent)
  })

  it('does not mix up fields that hold alike values', () => {
    const request = buildRequest(
      { ...filled, toAccountType: '1', recurrenceType: '2' },
      own
    )

    expect(request).toMatchObject({
      fromAccountType: '2',
      toAccountType: '1',
      instructionType: '1',
      recurrenceType: '2',
    })
  })

  it('leaves out hidden values', () => {
    const request = buildRequest(
      { ...filled, instructionType: '2', recurrenceType: '2' },
      own
    )

    const expected: Record<string, string> = {
      ...sent,
      instructionType: '2',
      recurrenceType: '2',
    }
    delete expected.amount
    delete expected.recurrenceInterval
    delete expected.recurrenceFrequency
    delete expected.recurrenceOnMonthDay
    expect(request).toStrictEqual(expected)
  })

  it.each([
    ['2028-02-29', '29 February'],
    // a date input accepts years that Date cannot hold
    ['275760-09-14', '14 September'],
  ])('sends only the day and month of %s', (picked, expected) => {
    const request = buildRequest(
      { ...filled, recurrenceOnMonthDay: picked },
      own
    )

    expect(request.recurrenceOnMonthDay).toBe(expected)
  })

  it('leaves out the month day for a weekly recurrence', () => {
    const request = buildRequest({ ...filled, recurrenceFrequency: '1' }, own)

    expect(request).not.toHaveProperty('recurrenceOnMonthDay')
    expect(request.recurrenceInterval).toBe('4')
  })
})

describe('templateParams', () => {
  it('passes each selection in its own argument', () => {
    expect(templateParams(filled, '42')).toEqual([
      undefined,
      42,
      11,
      2,
      8,
      43,
      12,
      2,
      1,
    ])
  })

  it('names the client only along with a from account type', () => {
    // Fineract answers a client without an account type with a server error
    const params = templateParams(
      { ...INITIAL_FORM, fromAccountType: '' },
      '42'
    )

    expect(params).toEqual(Array(9).fill(undefined))
  })
})
