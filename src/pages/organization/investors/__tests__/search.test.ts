/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import { buildSearchRequest, emptyFilters, validateFilters } from '../search'

describe('buildSearchRequest', () => {
  it('sends nothing when every filter is blank', () => {
    expect(buildSearchRequest(emptyFilters)).toEqual({})
  })

  it('leaves out whitespace-only text and trims the rest', () => {
    expect(buildSearchRequest({ ...emptyFilters, text: '   ' })).toEqual({})
    expect(buildSearchRequest({ ...emptyFilters, text: '  abc-123 ' })).toEqual(
      { text: 'abc-123' }
    )
  })

  it('sends effective dates as effectiveFromDate and effectiveToDate', () => {
    expect(
      buildSearchRequest({
        ...emptyFilters,
        effectiveFrom: '2020-02-01',
        effectiveTo: '2020-02-29',
      })
    ).toEqual({
      effectiveFromDate: '2020-02-01',
      effectiveToDate: '2020-02-29',
    })
  })

  it('sends settlement dates as submittedFromDate and submittedToDate', () => {
    // Fineract applies those two fields to the settlement date and ignores
    // settlementFromDate and settlementToDate
    const request = buildSearchRequest({
      ...emptyFilters,
      settlementFrom: '2020-03-01',
      settlementTo: '2020-03-31',
    })
    expect(request).toEqual({
      submittedFromDate: '2020-03-01',
      submittedToDate: '2020-03-31',
    })
    expect(request).not.toHaveProperty('settlementFromDate')
    expect(request).not.toHaveProperty('settlementToDate')
  })

  it('keeps one-sided ranges one-sided', () => {
    expect(
      buildSearchRequest({ ...emptyFilters, settlementTo: '2020-03-31' })
    ).toEqual({ submittedToDate: '2020-03-31' })
  })
})

describe('validateFilters', () => {
  it('accepts empty, one-sided, equal and ordered ranges', () => {
    expect(validateFilters(emptyFilters)).toEqual([])
    expect(
      validateFilters({ ...emptyFilters, effectiveFrom: '2020-02-01' })
    ).toEqual([])
    expect(
      validateFilters({
        ...emptyFilters,
        settlementFrom: '2020-02-29',
        settlementTo: '2020-02-29',
      })
    ).toEqual([])
    expect(
      validateFilters({
        ...emptyFilters,
        effectiveFrom: '2020-02-01',
        effectiveTo: '2020-02-29',
      })
    ).toEqual([])
  })

  it('rejects an effective range that ends before it starts', () => {
    expect(
      validateFilters({
        ...emptyFilters,
        effectiveFrom: '2020-03-01',
        effectiveTo: '2020-02-29',
      })
    ).toEqual(['effective'])
  })

  it('rejects a settlement range that ends before it starts', () => {
    expect(
      validateFilters({
        ...emptyFilters,
        settlementFrom: '2021-01-01',
        settlementTo: '2020-12-31',
      })
    ).toEqual(['settlement'])
  })

  it('accepts an effective range that starts and ends on one day', () => {
    expect(
      validateFilters({
        ...emptyFilters,
        effectiveFrom: '2020-02-29',
        effectiveTo: '2020-02-29',
      })
    ).toEqual([])
  })

  it('reports both ranges when both end before they start', () => {
    expect(
      validateFilters({
        effectiveFrom: '2020-03-31',
        effectiveTo: '2020-03-01',
        settlementFrom: '2021-01-01',
        settlementTo: '2020-12-31',
        text: '',
      })
    ).toEqual(['effective', 'settlement'])
  })
})
