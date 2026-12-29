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
import {
  extraVisibleFieldsFor,
  hiddenDefaultsFor,
  initialOverridesFor,
  initialStateFor,
  profileForRoute,
  type TemplateProfile,
} from '../config/profiles'
import { SEMI_MONTHLY_FREQUENCY_TYPE } from '../config/semiMonthly'
import { TEMPLATE_STEPS } from '../config/steps'
import { visibleFields } from '../wizard/selectors'
// Each Angular template's hiddenDefaultsFor, PROFILE_EXTRA_VISIBLE_FIELDS and
// PROFILE_INITIAL_OVERRIDES
import angularProfiles from './fixtures/profile-config.json'

const PROFILES: TemplateProfile[] = [
  'personal',
  'twoWheeler',
  'auto',
  'consumerDurable',
  'education',
  'agriculture',
  'gold',
  'loanAgainstSecurities',
  'home',
  'mortgage',
  'jlg',
]

/** The templates that start on the Progressive schedule. */
const PROGRESSIVE_PROFILES: TemplateProfile[] = [
  'personal',
  'twoWheeler',
  'auto',
  'consumerDurable',
  'gold',
  'loanAgainstSecurities',
  'home',
  'mortgage',
  'jlg',
]

/** Every field a template can show, with every dependent field showing. */
const shownFields = (profile: TemplateProfile) => {
  const form = {
    ...initialStateFor(profile),
    enableDownPayment: true,
    repaymentFrequencyType: SEMI_MONTHLY_FREQUENCY_TYPE,
  }
  return TEMPLATE_STEPS.flatMap(step =>
    visibleFields(step, form, profile).map(field => field.key)
  )
}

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

  it('returns a fresh copy of the hidden defaults on each call', () => {
    const first = hiddenDefaultsFor('personal') as Record<string, unknown>
    const baseline = structuredClone(first)

    first.description = 'Changed'
    ;(first.principalVariationsForBorrowerCycle as unknown[]).push('changed')

    expect(hiddenDefaultsFor('personal')).toEqual(baseline)
  })
})

describe.each(PROFILES)('the %s profile', profile => {
  it('shows no field its hidden defaults would overwrite', () => {
    const hidden = hiddenDefaultsFor(profile)

    expect(shownFields(profile).filter(field => field in hidden)).toEqual([])
  })
})

describe.each(PROGRESSIVE_PROFILES)('the %s profile', profile => {
  it('starts on the advanced payment allocation strategy', () => {
    expect(initialStateFor(profile).transactionProcessingStrategyCode).toBe(
      ADVANCED
    )
  })
})

describe.each([
  'gold',
  'loanAgainstSecurities',
  'home',
  'mortgage',
  'jlg',
] as const)('the %s profile', profile => {
  it('starts on a Progressive schedule with 360/30 days, and no ticket size of its own', () => {
    expect(initialStateFor(profile)).toMatchObject({
      loanScheduleType: 'Progressive',
      loanScheduleProcessingType: 'Horizontal',
      daysInYearType: 360,
      daysInMonthType: 30,
      principal: INITIAL_FORM_STATE.principal,
      numberOfRepayments: INITIAL_FORM_STATE.numberOfRepayments,
      interestRatePerPeriod: INITIAL_FORM_STATE.interestRatePerPeriod,
    })
  })

  it('lets the user choose the schedule type', () => {
    const shown = shownFields(profile)

    expect(shown).toContain('loanScheduleType')
    expect(shown).toContain('transactionProcessingStrategyCode')
  })
})

describe.each([
  ['education', 'mifos-standard-strategy'],
  ['agriculture', 'principal-interest-penalties-fees-order-strategy'],
] as const)('the %s profile', (profile, strategy) => {
  it('starts on the Cumulative schedule with its own strategy', () => {
    expect(initialStateFor(profile)).toMatchObject({
      loanScheduleType: 'Cumulative',
      transactionProcessingStrategyCode: strategy,
    })
  })

  it('pins the same schedule and strategy in the request', () => {
    expect(hiddenDefaultsFor(profile)).toMatchObject({
      loanScheduleType: 'Cumulative',
      transactionProcessingStrategyCode: strategy,
    })
  })
})

describe('Two Wheeler profile', () => {
  it('hides what Personal hides, but for the down payment % and the bucket', () => {
    const { description, ...twoWheeler } = hiddenDefaultsFor('twoWheeler')
    const {
      description: _personalDescription,
      disbursedAmountPercentageForDownPayment: _downPayment,
      delinquencyBucketId: _bucket,
      ...personal
    } = hiddenDefaultsFor('personal')

    expect(description).toBe('Two Wheeler Loan Product')
    expect(twoWheeler).toEqual(personal)
  })

  it('keeps down payment on', () => {
    expect(hiddenDefaultsFor('twoWheeler').enableDownPayment).toBe(true)
  })

  it('starts from its own values', () => {
    expect(initialStateFor('twoWheeler')).toMatchObject({
      principal: 80000,
      numberOfRepayments: 36,
      interestRatePerPeriod: 14,
      interestRateFrequencyType: 3,
      enableDownPayment: true,
      disbursedAmountPercentageForDownPayment: 20,
    })
  })
})

describe('JLG profile', () => {
  it('starts with every loan counted, and terms that vary by loan cycle', () => {
    expect(initialStateFor('jlg')).toMatchObject({
      includeInBorrowerCycle: true,
      useBorrowerCycle: true,
    })
  })

  it('leaves the variations to the loan cycle step', () => {
    expect(
      Object.keys(hiddenDefaultsFor('jlg')).filter(key =>
        key.endsWith('VariationsForBorrowerCycle')
      )
    ).toEqual([])
  })
})

describe.each(PROFILES)(
  'the %s profile, against the Angular web app',
  profile => {
    const angular = angularProfiles[profile]

    it('hides the same fields, with the same values', () => {
      expect(hiddenDefaultsFor(profile)).toEqual(angular.hiddenDefaults)
    })

    it('shows the same extra fields', () => {
      expect(extraVisibleFieldsFor(profile)).toEqual(angular.extraVisible)
    })

    it('starts from the same values', () => {
      expect(initialOverridesFor(profile)).toEqual(angular.initialOverrides)
    })
  }
)

describe('profileForRoute', () => {
  it.each([
    ['personal-loan', 'personal'],
    ['two-wheeler-loan', 'twoWheeler'],
    ['auto-loan', 'auto'],
    ['consumer-durable-loan', 'consumerDurable'],
    ['education-loan', 'education'],
    ['agriculture-loan', 'agriculture'],
    ['gold-loan', 'gold'],
    ['loan-against-securities', 'loanAgainstSecurities'],
    ['home-loan', 'home'],
    ['mortgage-loan', 'mortgage'],
    ['jlg-loan', 'jlg'],
    ['bnpl-loan', null],
    ['toString', null],
    [undefined, null],
  ])('opens %s as %s', (route, profile) => {
    expect(profileForRoute(route)).toBe(profile)
  })
})
