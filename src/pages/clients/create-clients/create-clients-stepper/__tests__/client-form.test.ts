/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
// The data table helpers load the API client, which reads window
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { TFunction } from 'i18next'

import type { ResultsetColumnHeaderData } from '@/fineract-api'
import type { RegexRunner } from '@/lib/regex-check'
import type { ClientTemplateDatatable } from '@/pages/clients/types'
import {
  ageFromDateOfBirth,
  buildClientRequest,
  datatablesForLegalForm,
  failsValidationRegex,
  isAddressEmpty,
  LEGAL_FORM_ENTITY,
  LEGAL_FORM_PERSON,
  validateAddresses,
  validateDatatable,
  validateGeneral,
} from '../client-form'

/** Returns the key, so a test can check which message was picked */
const t = ((key: string) => key) as unknown as TFunction<'clients'>

const occupation = {
  columnName: 'Occupation',
  columnDisplayType: 'STRING',
  isColumnNullable: false,
} as ResultsetColumnHeaderData
const income = {
  columnName: 'Monthly Income',
  columnDisplayType: 'DECIMAL',
  isColumnNullable: true,
} as ResultsetColumnHeaderData

const personTable: ClientTemplateDatatable = {
  registeredTableName: 'dt_blank_test',
  entitySubType: 'PERSON',
  columnHeaderData: [
    { columnName: 'client_id' } as ResultsetColumnHeaderData,
    occupation,
    income,
  ],
}
const entityTable: ClientTemplateDatatable = {
  registeredTableName: 'dt_entity',
  entitySubType: 'Entity',
  columnHeaderData: [],
}

const anyTable: ClientTemplateDatatable = {
  registeredTableName: 'dt_any_client',
  columnHeaderData: [],
}

const parts = {
  familyMembers: [],
  datatables: [],
  datatableValues: {},
}

describe('datatablesForLegalForm', () => {
  it('keeps the tables set up for the legal form', () => {
    const tables = [personTable, entityTable]
    expect(datatablesForLegalForm(tables, LEGAL_FORM_PERSON)).toEqual([
      personTable,
    ])
    expect(datatablesForLegalForm(tables, LEGAL_FORM_ENTITY)).toEqual([
      entityTable,
    ])
    expect(datatablesForLegalForm(undefined, LEGAL_FORM_PERSON)).toEqual([])
  })

  it('keeps a table with no subtype for both legal forms', () => {
    const tables = [personTable, entityTable, anyTable]
    expect(datatablesForLegalForm(tables, LEGAL_FORM_PERSON)).toEqual([
      personTable,
      anyTable,
    ])
    expect(datatablesForLegalForm(tables, LEGAL_FORM_ENTITY)).toEqual([
      entityTable,
      anyTable,
    ])
  })
})

describe('ageFromDateOfBirth', () => {
  it('counts a year only once the birthday has passed', () => {
    expect(ageFromDateOfBirth('1990-04-15', '2026-04-14')).toBe(35)
    expect(ageFromDateOfBirth('1990-04-15', '2026-04-15')).toBe(36)
    expect(ageFromDateOfBirth('', '2026-04-15')).toBeUndefined()
  })
})

describe('buildClientRequest', () => {
  it("sends a person's names and drops the entity fields", () => {
    const request = buildClientRequest({
      ...parts,
      form: {
        officeId: 1,
        legalFormId: LEGAL_FORM_PERSON,
        firstname: ' Asha ',
        lastname: 'Rao',
        fullname: 'Left over',
        genderId: 26,
        clientNonPersonDetails: { constitutionId: 28 },
        mobileNoCountryCode: 'IN',
        mobileNo: '09876543210',
        submittedOnDate: '2026-12-10',
      },
    })
    expect(request).toMatchObject({
      firstname: 'Asha',
      lastname: 'Rao',
      genderId: 26,
      mobileNo: '+919876543210',
      locale: 'en',
      dateFormat: 'yyyy-MM-dd',
    })
    expect(request).not.toHaveProperty('fullname')
    expect(request).not.toHaveProperty('clientNonPersonDetails')
    expect(request).not.toHaveProperty('mobileNoCountryCode')
  })

  it("sends an entity's name and details, not a person's", () => {
    const request = buildClientRequest({
      ...parts,
      form: {
        legalFormId: LEGAL_FORM_ENTITY,
        firstname: 'Left',
        lastname: 'Over',
        genderId: 26,
        isStaff: true,
        fullname: 'Acme Traders',
        clientNonPersonDetails: {
          constitutionId: 28,
          incorpNumber: ' INC-1 ',
          remarks: '',
          incorpValidityTillDate: '2030-01-01',
        },
      },
    })
    expect(request.fullname).toBe('Acme Traders')
    expect(request.clientNonPersonDetails).toEqual({
      constitutionId: 28,
      incorpNumber: 'INC-1',
      incorpValidityTillDate: '2030-01-01',
      locale: 'en',
      dateFormat: 'yyyy-MM-dd',
    })
    for (const key of ['firstname', 'lastname', 'genderId', 'isStaff']) {
      expect(request).not.toHaveProperty(key)
    }
  })

  it('sends the savings product only with Open Savings Account', () => {
    const form = { legalFormId: LEGAL_FORM_PERSON, savingsProductId: 1 }
    expect(
      buildClientRequest({ ...parts, form: { ...form, addSavings: true } })
        .savingsProductId
    ).toBe(1)
    expect(
      buildClientRequest({ ...parts, form: { ...form, addSavings: false } })
    ).not.toHaveProperty('savingsProductId')
  })

  it('adds family members, addresses and data table entries', () => {
    const request = buildClientRequest({
      form: { legalFormId: LEGAL_FORM_PERSON },
      familyMembers: [
        {
          firstName: 'Ravi',
          lastName: 'Rao',
          relationshipId: 36,
          middleName: '',
        },
      ],
      addresses: [{ addressTypeId: 32, city: 'Bengaluru', isActive: true }],
      datatables: [personTable],
      datatableValues: {
        dt_blank_test: { Occupation: 'Tailor', 'Monthly Income': '25000' },
      },
    })
    expect(request.familyMembers).toEqual([
      {
        firstName: 'Ravi',
        lastName: 'Rao',
        relationshipId: 36,
        locale: 'en',
        dateFormat: 'yyyy-MM-dd',
      },
    ])
    expect(request.address).toEqual([
      { addressTypeId: 32, city: 'Bengaluru', isActive: true },
    ])
    expect(request.datatables).toEqual([
      {
        registeredTableName: 'dt_blank_test',
        data: { Occupation: 'Tailor', 'Monthly Income': 25000, locale: 'en' },
      },
    ])
  })

  it('leaves out addresses when they are turned off', () => {
    const request = buildClientRequest({
      ...parts,
      form: { legalFormId: LEGAL_FORM_PERSON },
    })
    expect(request).not.toHaveProperty('address')
    expect(request).not.toHaveProperty('familyMembers')
    expect(request).not.toHaveProperty('datatables')
  })
})

describe('validateGeneral', () => {
  const person = {
    officeId: 1,
    legalFormId: LEGAL_FORM_PERSON,
    firstname: 'Asha',
    lastname: 'Rao',
    submittedOnDate: '2020-01-01',
  }

  it('accepts a complete person', () => {
    expect(validateGeneral(person, t)).toBeNull()
  })

  it('asks for an entity name and constitution', () => {
    const entity = { ...person, legalFormId: LEGAL_FORM_ENTITY }
    expect(validateGeneral(entity, t)).toBe('form.errors.entityNameRequired')
    expect(validateGeneral({ ...entity, fullname: 'Acme' }, t)).toBe(
      'form.errors.constitutionRequired'
    )
    expect(
      validateGeneral(
        {
          ...entity,
          fullname: 'Acme',
          clientNonPersonDetails: { constitutionId: 28 },
        },
        t
      )
    ).toBeNull()
  })

  it('asks for a savings product with Open Savings Account', () => {
    expect(validateGeneral({ ...person, addSavings: true }, t)).toBe(
      'form.errors.savingsProductRequired'
    )
  })
})

describe('validateAddresses', () => {
  it('asks for at least one address', () => {
    expect(validateAddresses([], 'loaded', t)).toBe(
      'form.errors.addressRequired'
    )
    expect(validateAddresses([{ addressTypeId: 32 }], 'loaded', t)).toBeNull()
  })

  it('says why no address could be added before the fields load', () => {
    expect(validateAddresses([], 'loading', t)).toBe(
      'form.loadingAddressFields'
    )
    expect(validateAddresses([], 'error', t)).toBe(
      'form.errors.addressFieldsFailed'
    )
  })
})

describe('isAddressEmpty', () => {
  it('treats an address with only blanks and the active flag as empty', () => {
    expect(isAddressEmpty({})).toBe(true)
    expect(isAddressEmpty({ isActive: false, city: '  ' })).toBe(true)
    expect(isAddressEmpty({ city: 'Bengaluru' })).toBe(false)
    expect(isAddressEmpty({ addressTypeId: 32 })).toBe(false)
  })
})

describe('failsValidationRegex', () => {
  /** Runs the test on this thread; the worker is covered in regex-check */
  const inProcess: RegexRunner = async (pattern, value) =>
    new RegExp(pattern).test(value)
  const check = (value: string, pattern?: string) =>
    failsValidationRegex(value, pattern, inProcess)

  it('matches the whole value, as Fineract does', async () => {
    expect(await check('560001', '[0-9]{6}')).toBe(false)
    expect(await check('abc', '^[0-9]{6}$')).toBe(true)
    expect(await check('5600012', '[0-9]{6}')).toBe(true)
  })

  it('leaves patterns Java reads differently to Fineract', async () => {
    // Java matches Alice against \p{L}+; JavaScript would reject it
    expect(await check('Alice', '\\p{L}+')).toBe(false)
    expect(await check('ABC', '(?i)[a-z]+')).toBe(false)
    expect(await check('aaa', 'a++')).toBe(false)
    expect(await check('c', '[a-z&&[^b]]')).toBe(false)
    expect(await check('Main St', '\\Q*\\E')).toBe(false)
    expect(await check('abc', '\\A[a-z]+\\Z')).toBe(false)
    // \S is ASCII-only in Java, so a non-breaking space passes there
    expect(await check('A\u00a0B', '\\S+')).toBe(false)
    expect(await check('A B', '[^\\s]+')).toBe(false)
    expect(await check('ab', '\\bab\\b')).toBe(false)
  })

  it('still checks patterns both read the same way', async () => {
    expect(await check('AB12', '[A-Z]{2}\\d{2}')).toBe(false)
    expect(await check('AB1', '[A-Z]{2}\\d{2}')).toBe(true)
    expect(await check('a1', '(?:[a-z]\\d)+')).toBe(false)
    expect(await check('aa', 'a+?')).toBe(false)
    expect(await check('x', '(?=x)[a-z]')).toBe(false)
  })

  it('accepts any value with no pattern or one it cannot read', async () => {
    expect(await check('abc', '')).toBe(false)
    expect(await check('abc', undefined)).toBe(false)
    expect(await check('abc', '([')).toBe(false)
  })

  it('leaves the value to Fineract when the test does not finish', async () => {
    const timedOut: RegexRunner = async () => undefined
    expect(await failsValidationRegex('aaaa!', '([a-z]+ ?)*', timedOut)).toBe(
      false
    )
  })
})

describe('validateDatatable', () => {
  it('asks for the required columns', () => {
    expect(validateDatatable(personTable, { Occupation: ' ' }, t)).toBe(
      'form.errors.datatableRequired'
    )
    expect(
      validateDatatable(personTable, { Occupation: 'Tailor' }, t)
    ).toBeNull()
  })

  it('asks for a whole number in an Integer column', () => {
    const table: ClientTemplateDatatable = {
      registeredTableName: 'dt_numbers',
      columnHeaderData: [
        {
          columnName: 'children',
          columnDisplayType: 'INTEGER',
        } as ResultsetColumnHeaderData,
        income,
      ],
    }
    expect(validateDatatable(table, { children: '1.5' }, t)).toBe(
      'form.errors.datatableNotWholeNumber'
    )
    expect(validateDatatable(table, { children: '2' }, t)).toBeNull()
    // Past 2^53 - 1 the number would be rounded on the way to Fineract
    expect(validateDatatable(table, { children: '9007199254740993' }, t)).toBe(
      'form.errors.datatableNotWholeNumber'
    )
    expect(
      validateDatatable(table, { children: '9007199254740991' }, t)
    ).toBeNull()
    // A Decimal column takes a fraction, but not text
    expect(
      validateDatatable(table, { 'Monthly Income': '2500.75' }, t)
    ).toBeNull()
    expect(validateDatatable(table, { 'Monthly Income': 'abc' }, t)).toBe(
      'form.errors.datatableNotNumber'
    )
  })
})
