/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import { ADVANCED_PAYMENT_ALLOCATION_STRATEGY as ADVANCED } from '../../loanScheduleRules'
import { INITIAL_FORM_STATE } from '../config/formState'
import { hiddenDefaultsFor, initialStateFor } from '../config/profiles'
import { TEMPLATE_STEPS } from '../config/steps'

const shownFields = TEMPLATE_STEPS.flatMap(step =>
  step.fields.map(field => field.key)
)

describe('Personal Loan profile', () => {
  it('starts on the advanced payment allocation strategy', () => {
    expect(initialStateFor('personal').transactionProcessingStrategyCode).toBe(
      ADVANCED
    )
  })

  it('leaves INITIAL_FORM_STATE as it was', () => {
    const before = structuredClone(INITIAL_FORM_STATE)

    initialStateFor('personal').name = 'Changed'

    expect(INITIAL_FORM_STATE).toEqual(before)
  })

  it('shows no field its hidden defaults would overwrite', () => {
    const hidden = hiddenDefaultsFor('personal')

    expect(shownFields.filter(field => field in hidden)).toEqual([])
  })

  it('returns a fresh copy of the hidden defaults on each call', () => {
    const first = hiddenDefaultsFor('personal') as Record<string, unknown>
    const baseline = structuredClone(first)

    first.description = 'Changed'
    ;(first.principalVariationsForBorrowerCycle as unknown[]).push('changed')

    expect(hiddenDefaultsFor('personal')).toEqual(baseline)
  })
})
