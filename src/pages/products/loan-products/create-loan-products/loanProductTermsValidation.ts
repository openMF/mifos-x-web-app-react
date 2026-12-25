/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { PostLoanProductsRequest } from '@/fineract-api'

export interface LoanProductTermsData extends Partial<PostLoanProductsRequest> {
  isZeroInterest?: boolean
  isLinkedToFloatingInterestRates?: boolean
}

export const INTEREST_RATE_ERRORS = {
  NEGATIVE: 'Interest rate cannot be negative.',
  DEFAULT_REQUIRED_AND_POSITIVE:
    'Default nominal interest rate must be greater than 0.',
  MIN_EXCEEDS_DEFAULT:
    'Minimum interest rate cannot exceed default interest rate.',
  MAX_LESS_THAN_DEFAULT:
    'Maximum interest rate cannot be less than default interest rate.',
  MIN_EXCEEDS_MAX: 'Minimum interest rate cannot exceed maximum interest rate.',
} as const

export interface LoanProductTermsFieldErrors {
  minInterestRatePerPeriod?: string
  interestRatePerPeriod?: string
  maxInterestRatePerPeriod?: string
}

/**
 * Validates individual interest rate fields for inline display in LoanProductTermsStep.
 */
export const getInterestRateFieldErrors = (
  data: LoanProductTermsData,
  options?: { showRequiredWhenEmpty?: boolean }
): LoanProductTermsFieldErrors => {
  if (data.isZeroInterest || data.isLinkedToFloatingInterestRates) {
    return {}
  }

  const errors: LoanProductTermsFieldErrors = {}
  const {
    minInterestRatePerPeriod,
    interestRatePerPeriod,
    maxInterestRatePerPeriod,
  } = data

  if (
    minInterestRatePerPeriod !== undefined &&
    minInterestRatePerPeriod !== null &&
    minInterestRatePerPeriod < 0
  ) {
    errors.minInterestRatePerPeriod = INTEREST_RATE_ERRORS.NEGATIVE
  }

  if (interestRatePerPeriod !== undefined && interestRatePerPeriod !== null) {
    if (interestRatePerPeriod < 0) {
      errors.interestRatePerPeriod = INTEREST_RATE_ERRORS.NEGATIVE
    } else if (interestRatePerPeriod === 0) {
      errors.interestRatePerPeriod =
        INTEREST_RATE_ERRORS.DEFAULT_REQUIRED_AND_POSITIVE
    }
  } else if (options?.showRequiredWhenEmpty) {
    errors.interestRatePerPeriod =
      INTEREST_RATE_ERRORS.DEFAULT_REQUIRED_AND_POSITIVE
  }

  if (
    maxInterestRatePerPeriod !== undefined &&
    maxInterestRatePerPeriod !== null &&
    maxInterestRatePerPeriod < 0
  ) {
    errors.maxInterestRatePerPeriod = INTEREST_RATE_ERRORS.NEGATIVE
  }

  // Cross-field checks (only if individual values are non-negative)
  if (!errors.minInterestRatePerPeriod && !errors.interestRatePerPeriod) {
    if (
      minInterestRatePerPeriod !== undefined &&
      minInterestRatePerPeriod !== null &&
      interestRatePerPeriod !== undefined &&
      interestRatePerPeriod !== null &&
      minInterestRatePerPeriod > interestRatePerPeriod
    ) {
      errors.minInterestRatePerPeriod = INTEREST_RATE_ERRORS.MIN_EXCEEDS_DEFAULT
    }
  }

  if (!errors.maxInterestRatePerPeriod && !errors.interestRatePerPeriod) {
    if (
      maxInterestRatePerPeriod !== undefined &&
      maxInterestRatePerPeriod !== null &&
      interestRatePerPeriod !== undefined &&
      interestRatePerPeriod !== null &&
      maxInterestRatePerPeriod < interestRatePerPeriod
    ) {
      errors.maxInterestRatePerPeriod =
        INTEREST_RATE_ERRORS.MAX_LESS_THAN_DEFAULT
    }
  }

  if (
    !errors.minInterestRatePerPeriod &&
    !errors.maxInterestRatePerPeriod &&
    minInterestRatePerPeriod !== undefined &&
    minInterestRatePerPeriod !== null &&
    maxInterestRatePerPeriod !== undefined &&
    maxInterestRatePerPeriod !== null &&
    minInterestRatePerPeriod > maxInterestRatePerPeriod
  ) {
    errors.minInterestRatePerPeriod = INTEREST_RATE_ERRORS.MIN_EXCEEDS_MAX
  }

  return errors
}

/**
 * Validates the loan product terms step for MultiStepForm stepper progression.
 * Returns an error message string if validation fails, or null if valid.
 */
export const validateLoanProductTerms = (
  data: LoanProductTermsData
): string | null => {
  if (data.isZeroInterest || data.isLinkedToFloatingInterestRates) {
    return null
  }

  const {
    minInterestRatePerPeriod,
    interestRatePerPeriod,
    maxInterestRatePerPeriod,
  } = data

  // No Negative Values: Neither Min, Default, nor Max can be < 0
  if (
    (minInterestRatePerPeriod !== undefined &&
      minInterestRatePerPeriod !== null &&
      minInterestRatePerPeriod < 0) ||
    (interestRatePerPeriod !== undefined &&
      interestRatePerPeriod !== null &&
      interestRatePerPeriod < 0) ||
    (maxInterestRatePerPeriod !== undefined &&
      maxInterestRatePerPeriod !== null &&
      maxInterestRatePerPeriod < 0)
  ) {
    return INTEREST_RATE_ERRORS.NEGATIVE
  }

  // Default Rate must be > 0: interestRatePerPeriod is required and must be strictly positive (> 0)
  if (
    interestRatePerPeriod === undefined ||
    interestRatePerPeriod === null ||
    isNaN(interestRatePerPeriod) ||
    interestRatePerPeriod <= 0
  ) {
    return INTEREST_RATE_ERRORS.DEFAULT_REQUIRED_AND_POSITIVE
  }

  // Min <= Default: If minInterestRatePerPeriod is provided, min <= default
  if (
    minInterestRatePerPeriod !== undefined &&
    minInterestRatePerPeriod !== null &&
    minInterestRatePerPeriod > interestRatePerPeriod
  ) {
    return INTEREST_RATE_ERRORS.MIN_EXCEEDS_DEFAULT
  }

  // Max >= Default: If maxInterestRatePerPeriod is provided, max >= default
  if (
    maxInterestRatePerPeriod !== undefined &&
    maxInterestRatePerPeriod !== null &&
    maxInterestRatePerPeriod < interestRatePerPeriod
  ) {
    return INTEREST_RATE_ERRORS.MAX_LESS_THAN_DEFAULT
  }

  // Min <= Max: If both Min and Max are provided, min <= max
  if (
    minInterestRatePerPeriod !== undefined &&
    minInterestRatePerPeriod !== null &&
    maxInterestRatePerPeriod !== undefined &&
    maxInterestRatePerPeriod !== null &&
    minInterestRatePerPeriod > maxInterestRatePerPeriod
  ) {
    return INTEREST_RATE_ERRORS.MIN_EXCEEDS_MAX
  }

  return null
}
