/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'

import {
  buildClientUpdateRequest,
  composeMobileNo,
  createEditClientForm,
  splitMobileNo,
} from '../edit-client-form'

describe('splitMobileNo', () => {
  it('splits a number with a country code', () => {
    expect(splitMobileNo('+919876501234')).toEqual({
      country: 'IN',
      number: '9876501234',
    })
  })

  it('keeps a number without + as it is, with no country', () => {
    expect(splitMobileNo('9876501111')).toEqual({
      country: '',
      number: '9876501111',
    })
  })

  it('does not pick a country for a code shared by countries', () => {
    expect(splitMobileNo('+15551234')).toEqual({
      country: '',
      number: '+15551234',
    })
  })

  it('keeps a number that is only a country code', () => {
    expect(splitMobileNo('+91')).toEqual({ country: '', number: '+91' })
  })
})

describe('composeMobileNo', () => {
  it('adds the country code and drops the trunk prefix', () => {
    expect(composeMobileNo('IN', '09876501234')).toBe('+919876501234')
  })

  it('keeps the number when no country is picked', () => {
    expect(composeMobileNo('', '9876501111')).toBe('9876501111')
  })

  it('keeps a number that already has a country code', () => {
    expect(composeMobileNo('IN', '+447700900123')).toBe('+447700900123')
  })

  it('gives an empty text for an empty number', () => {
    expect(composeMobileNo('IN', '  ')).toBe('')
  })
})

describe('createEditClientForm', () => {
  it('fills the form with the saved values', () => {
    const form = createEditClientForm({
      firstname: 'Ana',
      lastname: 'Silva',
      dateOfBirth: [2000, 1, 15],
      gender: { id: 28 },
      staffId: 12,
      mobileNo: '+919876501234',
      clientType: { id: 23 },
      timeline: {
        submittedOnDate: [2026, 12, 3],
        activatedOnDate: [2026, 12, 4],
      },
    })

    expect(form).toMatchObject({
      firstname: 'Ana',
      middlename: '',
      lastname: 'Silva',
      dateOfBirth: '2000-01-15',
      genderId: '28',
      staffId: '12',
      mobileCountry: 'IN',
      mobileNo: '9876501234',
      clientTypeId: '23',
      clientClassificationId: '',
      submittedOnDate: '2026-12-03',
      activationDate: '2026-12-04',
    })
  })
})

describe('buildClientUpdateRequest', () => {
  const form = createEditClientForm({
    firstname: ' Ana ',
    lastname: 'Silva',
    fullname: '',
    mobileNo: '+919876501234',
    timeline: {
      submittedOnDate: [2026, 12, 3],
      activatedOnDate: [2026, 12, 4],
    },
  })

  it('sends the names of a person and clears the empty fields', () => {
    expect(buildClientUpdateRequest(form, false, true)).toEqual({
      firstname: 'Ana',
      middlename: null,
      lastname: 'Silva',
      genderId: null,
      externalId: null,
      staffId: null,
      mobileNo: '+919876501234',
      emailAddress: null,
      clientTypeId: null,
      clientClassificationId: null,
      submittedOnDate: '2026-12-03',
      activationDate: '2026-12-04',
      locale: 'en',
      dateFormat: 'yyyy-MM-dd',
    })
  })

  it('sends only the full name of an entity', () => {
    const request = buildClientUpdateRequest(
      { ...form, fullname: 'GSoC Check Ltd' },
      true,
      true
    )

    expect(request).toMatchObject({ fullname: 'GSoC Check Ltd' })
    expect(request).not.toHaveProperty('firstname')
    expect(request).not.toHaveProperty('genderId')
  })

  it('sends the date of birth only when it is filled in', () => {
    expect(
      buildClientUpdateRequest(
        { ...form, dateOfBirth: '2000-01-15' },
        false,
        true
      )
    ).toMatchObject({ dateOfBirth: '2000-01-15' })
    expect(buildClientUpdateRequest(form, false, true)).not.toHaveProperty(
      'dateOfBirth'
    )
  })

  it('does not send an activation date for a pending client', () => {
    expect(buildClientUpdateRequest(form, false, false)).not.toHaveProperty(
      'activationDate'
    )
  })
})

describe('buildClientUpdateRequest mobile number', () => {
  const formFor = (mobileNo: string) =>
    createEditClientForm({
      firstname: 'Ana',
      lastname: 'Silva',
      mobileNo,
      timeline: { submittedOnDate: [2026, 12, 3] },
    })

  it('sends a saved number as it was when the mobile fields were not changed', () => {
    // the 0 of a Rome number and the 8 of a Russian 800 number belong to it
    for (const saved of ['+390612345678', '+78005553535']) {
      expect(
        buildClientUpdateRequest(formFor(saved), false, false, saved).mobileNo
      ).toBe(saved)
    }
  })

  it('keeps every digit when a saved number of the same country is edited', () => {
    const form = { ...formFor('+390612345678'), mobileNo: '0612345679' }

    expect(
      buildClientUpdateRequest(form, false, false, '+390612345678').mobileNo
    ).toBe('+390612345679')
  })

  it('keeps the 0 of a new Italian number, as Italy has no trunk prefix', () => {
    const form = { ...formFor('+393331234567'), mobileNo: '0612345678' }

    expect(
      buildClientUpdateRequest(form, false, false, '+393331234567').mobileNo
    ).toBe('+390612345678')
  })

  it('drops a typed trunk prefix when the saved number did not have it', () => {
    const form = { ...formFor('+919876501234'), mobileNo: '09876501235' }

    expect(
      buildClientUpdateRequest(form, false, false, '+919876501234').mobileNo
    ).toBe('+919876501235')
  })

  it('still drops the trunk prefix of a newly typed number', () => {
    const form = {
      ...formFor(''),
      mobileCountry: 'IN',
      mobileNo: '09876501234',
    }

    expect(buildClientUpdateRequest(form, false, false, '').mobileNo).toBe(
      '+919876501234'
    )
  })
})
