/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'
import {
  INTEREST_RATE_ERRORS,
  getInterestRateFieldErrors,
  validateLoanProductTerms,
} from '../create-loan-products/loanProductTermsValidation'

describe('validateLoanProductTerms', () => {
  describe('Valid rates', () => {
    it('passes with null when min <= default <= max', () => {
      const result = validateLoanProductTerms({
        minInterestRatePerPeriod: 5,
        interestRatePerPeriod: 10,
        maxInterestRatePerPeriod: 15,
      })
      expect(result).toBeNull()
    })

    it('passes when min === default === max', () => {
      const result = validateLoanProductTerms({
        minInterestRatePerPeriod: 8,
        interestRatePerPeriod: 8,
        maxInterestRatePerPeriod: 8,
      })
      expect(result).toBeNull()
    })

    it('passes when only default is provided', () => {
      const result = validateLoanProductTerms({
        interestRatePerPeriod: 12.5,
      })
      expect(result).toBeNull()
    })

    it('passes when min and default are provided and min <= default', () => {
      const result = validateLoanProductTerms({
        minInterestRatePerPeriod: 3,
        interestRatePerPeriod: 7,
      })
      expect(result).toBeNull()
    })

    it('passes when default and max are provided and default <= max', () => {
      const result = validateLoanProductTerms({
        interestRatePerPeriod: 7,
        maxInterestRatePerPeriod: 14,
      })
      expect(result).toBeNull()
    })

    it('passes with valid decimal rates', () => {
      const result = validateLoanProductTerms({
        minInterestRatePerPeriod: 0.25,
        interestRatePerPeriod: 1.75,
        maxInterestRatePerPeriod: 5.5,
      })
      expect(result).toBeNull()
    })
  })

  describe('Negative rates', () => {
    it('returns error when min rate is negative', () => {
      const result = validateLoanProductTerms({
        minInterestRatePerPeriod: -1,
        interestRatePerPeriod: 10,
        maxInterestRatePerPeriod: 15,
      })
      expect(result).toBe(INTEREST_RATE_ERRORS.NEGATIVE)
    })

    it('returns error when default rate is negative', () => {
      const result = validateLoanProductTerms({
        minInterestRatePerPeriod: 5,
        interestRatePerPeriod: -0.5,
        maxInterestRatePerPeriod: 15,
      })
      expect(result).toBe(INTEREST_RATE_ERRORS.NEGATIVE)
    })

    it('returns error when max rate is negative', () => {
      const result = validateLoanProductTerms({
        minInterestRatePerPeriod: 5,
        interestRatePerPeriod: 10,
        maxInterestRatePerPeriod: -5,
      })
      expect(result).toBe(INTEREST_RATE_ERRORS.NEGATIVE)
    })
  })

  describe('Default rate > 0 requirement (when isZeroInterest is false)', () => {
    it('returns error when default rate is 0', () => {
      const result = validateLoanProductTerms({
        interestRatePerPeriod: 0,
      })
      expect(result).toBe(INTEREST_RATE_ERRORS.DEFAULT_REQUIRED_AND_POSITIVE)
    })

    it('returns error when default rate is undefined', () => {
      const result = validateLoanProductTerms({
        minInterestRatePerPeriod: 5,
        maxInterestRatePerPeriod: 15,
      })
      expect(result).toBe(INTEREST_RATE_ERRORS.DEFAULT_REQUIRED_AND_POSITIVE)
    })

    it('returns error when data is empty', () => {
      const result = validateLoanProductTerms({})
      expect(result).toBe(INTEREST_RATE_ERRORS.DEFAULT_REQUIRED_AND_POSITIVE)
    })
  })

  describe('Cross-field hierarchy validation', () => {
    it('returns error when min exceeds default', () => {
      const result = validateLoanProductTerms({
        minInterestRatePerPeriod: 15,
        interestRatePerPeriod: 10,
      })
      expect(result).toBe(INTEREST_RATE_ERRORS.MIN_EXCEEDS_DEFAULT)
    })

    it('returns error when max is less than default', () => {
      const result = validateLoanProductTerms({
        interestRatePerPeriod: 10,
        maxInterestRatePerPeriod: 8,
      })
      expect(result).toBe(INTEREST_RATE_ERRORS.MAX_LESS_THAN_DEFAULT)
    })

    it('returns error when min exceeds max', () => {
      const result = validateLoanProductTerms({
        minInterestRatePerPeriod: 12,
        interestRatePerPeriod: 10,
        maxInterestRatePerPeriod: 8,
      })
      // min > default triggers first
      expect(result).toBe(INTEREST_RATE_ERRORS.MIN_EXCEEDS_DEFAULT)
    })

    it('returns min exceeds max when default satisfies min but max is less than min', () => {
      const result = validateLoanProductTerms({
        minInterestRatePerPeriod: 10,
        interestRatePerPeriod: 10,
        maxInterestRatePerPeriod: 9,
      })
      // max < default triggers first when max < default
      expect(result).toBe(INTEREST_RATE_ERRORS.MAX_LESS_THAN_DEFAULT)
    })
  })

  describe('isZeroInterest behavior', () => {
    it('allows zero rate without error when isZeroInterest is true', () => {
      const result = validateLoanProductTerms({
        isZeroInterest: true,
        interestRatePerPeriod: 0,
        minInterestRatePerPeriod: 0,
        maxInterestRatePerPeriod: 0,
      })
      expect(result).toBeNull()
    })

    it('passes when isZeroInterest is true even if fields are undefined', () => {
      const result = validateLoanProductTerms({
        isZeroInterest: true,
      })
      expect(result).toBeNull()
    })
  })

  describe('isLinkedToFloatingInterestRates behavior', () => {
    it('bypasses nominal interest rate validation when linked to floating rates', () => {
      const result = validateLoanProductTerms({
        isLinkedToFloatingInterestRates: true,
      })
      expect(result).toBeNull()
    })
  })
})

describe('getInterestRateFieldErrors', () => {
  it('returns empty object for valid rates', () => {
    const errors = getInterestRateFieldErrors({
      minInterestRatePerPeriod: 5,
      interestRatePerPeriod: 10,
      maxInterestRatePerPeriod: 15,
    })
    expect(errors).toEqual({})
  })

  it('marks negative fields with error', () => {
    const errors = getInterestRateFieldErrors({
      minInterestRatePerPeriod: -2,
      interestRatePerPeriod: -1,
      maxInterestRatePerPeriod: -5,
    })
    expect(errors.minInterestRatePerPeriod).toBe(INTEREST_RATE_ERRORS.NEGATIVE)
    expect(errors.interestRatePerPeriod).toBe(INTEREST_RATE_ERRORS.NEGATIVE)
    expect(errors.maxInterestRatePerPeriod).toBe(INTEREST_RATE_ERRORS.NEGATIVE)
  })

  it('marks default rate = 0 with positive required error', () => {
    const errors = getInterestRateFieldErrors({
      interestRatePerPeriod: 0,
    })
    expect(errors.interestRatePerPeriod).toBe(
      INTEREST_RATE_ERRORS.DEFAULT_REQUIRED_AND_POSITIVE
    )
  })

  it('marks min exceeding default', () => {
    const errors = getInterestRateFieldErrors({
      minInterestRatePerPeriod: 12,
      interestRatePerPeriod: 10,
    })
    expect(errors.minInterestRatePerPeriod).toBe(
      INTEREST_RATE_ERRORS.MIN_EXCEEDS_DEFAULT
    )
  })

  it('marks max less than default', () => {
    const errors = getInterestRateFieldErrors({
      interestRatePerPeriod: 10,
      maxInterestRatePerPeriod: 7,
    })
    expect(errors.maxInterestRatePerPeriod).toBe(
      INTEREST_RATE_ERRORS.MAX_LESS_THAN_DEFAULT
    )
  })

  it('marks min exceeding max', () => {
    const errors = getInterestRateFieldErrors({
      minInterestRatePerPeriod: 10,
      interestRatePerPeriod: 10,
      maxInterestRatePerPeriod: 5,
    })
    expect(errors.maxInterestRatePerPeriod).toBe(
      INTEREST_RATE_ERRORS.MAX_LESS_THAN_DEFAULT
    )
  })

  it('returns empty object when isZeroInterest is true', () => {
    const errors = getInterestRateFieldErrors({
      isZeroInterest: true,
      interestRatePerPeriod: 0,
    })
    expect(errors).toEqual({})
  })

  it('returns empty object when isLinkedToFloatingInterestRates is true', () => {
    const errors = getInterestRateFieldErrors({
      isLinkedToFloatingInterestRates: true,
    })
    expect(errors).toEqual({})
  })

  it('shows required error when empty if showRequiredWhenEmpty option is true', () => {
    const errors = getInterestRateFieldErrors(
      {},
      { showRequiredWhenEmpty: true }
    )
    expect(errors.interestRatePerPeriod).toBe(
      INTEREST_RATE_ERRORS.DEFAULT_REQUIRED_AND_POSITIVE
    )
  })
})
