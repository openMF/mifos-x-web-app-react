/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import type { GetLoanProductsTemplateResponse } from '@/fineract-api'
import { ADVANCED_PAYMENT_ALLOCATION_STRATEGY as ADVANCED } from '../../loanScheduleRules'
import {
  initialAllocations,
  type AllocationTemplate,
} from '../../shared-steps/payment-allocation/allocationModel'
import type { FormKey, FormState } from '../config/formState'
import { initialStateFor, type TemplateProfile } from '../config/profiles'
import { SEMI_MONTHLY_FREQUENCY_TYPE as SEMI_MONTHLY } from '../config/semiMonthly'
import {
  TEMPLATE_STEPS,
  type StepId,
  type TemplateField,
  type TemplateStep,
} from '../config/steps'
import {
  fieldError,
  fieldOptions,
  isLocked,
  showsStepErrors,
  stepFromUrl,
  stepStatus,
  submitBlockers,
  visibleFields,
  type WizardValues,
} from '../wizard/selectors'
import { initialWizardState, type WizardState } from '../wizard/wizardReducer'

const PAYMENT_RULES = [
  'PAST_DUE_PENALTY',
  'PAST_DUE_FEE',
  'PAST_DUE_PRINCIPAL',
  'PAST_DUE_INTEREST',
  'DUE_PENALTY',
  'DUE_FEE',
  'DUE_PRINCIPAL',
  'DUE_INTEREST',
  'IN_ADVANCE_PENALTY',
  'IN_ADVANCE_FEE',
  'IN_ADVANCE_PRINCIPAL',
  'IN_ADVANCE_INTEREST',
]

const allocationTemplate: AllocationTemplate = {
  advancedPaymentAllocationTypes: PAYMENT_RULES.map(code => ({ code })),
  advancedPaymentAllocationFutureInstallmentAllocationRules: [
    { code: 'NEXT_INSTALLMENT' },
  ],
}

const step = (id: StepId): TemplateStep =>
  TEMPLATE_STEPS.find(candidate => candidate.id === id)!

const field = (key: FormKey): TemplateField =>
  TEMPLATE_STEPS.flatMap(s => s.fields).find(f => f.key === key)!

/** A Personal form with every required field filled. */
const filled = (changes: Partial<FormState> = {}): FormState => ({
  ...initialStateFor('personal'),
  name: 'Personal Loan',
  shortName: 'PL1',
  currencyCode: 'USD',
  principal: 50000,
  interestRatePerPeriod: 12,
  ...changes,
})

const values = (changes: Partial<WizardValues> = {}): WizardValues => ({
  profile: 'personal',
  form: filled(),
  allocations: initialAllocations(allocationTemplate),
  shared: { accountingRule: 1, charges: [] },
  ...changes,
})

const semiMonthly = (
  first: number | null,
  second: number | null
): Partial<FormState> => ({
  repaymentFrequencyType: SEMI_MONTHLY,
  repaymentEvery: 1,
  firstRepaymentDayOfMonth: first,
  secondRepaymentDayOfMonth: second,
})

describe('visibleFields', () => {
  const dayKeys = (form: FormState) =>
    visibleFields(step('terms'), form, 'personal')
      .map(f => f.key)
      .filter(key => key.endsWith('RepaymentDayOfMonth'))

  it('shows the two due days only on the semi-monthly frequency', () => {
    expect(dayKeys(filled({ repaymentFrequencyType: SEMI_MONTHLY }))).toEqual([
      'firstRepaymentDayOfMonth',
      'secondRepaymentDayOfMonth',
    ])
    expect(dayKeys(filled({ repaymentFrequencyType: 2 }))).toEqual([])
  })

  it.each<[TemplateProfile, string[]]>([
    ['personal', []],
    [
      'twoWheeler',
      ['delinquencyBucketId', 'disbursedAmountPercentageForDownPayment'],
    ],
  ])('shows %s the settings Personal hides: %j', (profile, extra) => {
    const keys = visibleFields(
      step('settings'),
      filled({ enableDownPayment: true }),
      profile
    ).map(f => f.key)

    expect(keys.slice(7)).toEqual(extra)
  })

  it('shows the down payment % only while down payment is on', () => {
    const shown = (enableDownPayment: boolean) =>
      visibleFields(
        step('settings'),
        filled({ enableDownPayment }),
        'twoWheeler'
      )
        .map(f => f.key)
        .includes('disbursedAmountPercentageForDownPayment')

    expect(shown(true)).toBe(true)
    expect(shown(false)).toBe(false)
  })

  it('locks "repaid every" only on the semi-monthly frequency', () => {
    const repaymentEvery = field('repaymentEvery')

    expect(
      isLocked(repaymentEvery, filled({ repaymentFrequencyType: SEMI_MONTHLY }))
    ).toBe(true)
    expect(isLocked(repaymentEvery, filled())).toBe(false)
  })
})

describe('fieldError', () => {
  it.each<[FormKey, FormState[FormKey], string | null]>([
    ['name', '', 'required'],
    ['externalId', '', null],
    ['principal', 0, 'min'],
    ['principal', 1, null],
    ['numberOfRepayments', 1.5, 'decimals'],
    ['numberOfRepayments', 12, null],
    ['interestRatePerPeriod', 1.1234567, 'decimals'],
    ['interestRatePerPeriod', 1.123456, null],
    ['interestRatePerPeriod', -1, 'min'],
    ['shortName', 'PLONE', 'maxLength'],
    ['shortName', 'PL1', null],
    ['graceOnPrincipalPayment', '', null],
    // Fineract's down payment rule: 1 to 100, up to 6 decimals
    ['disbursedAmountPercentageForDownPayment', '', 'required'],
    ['disbursedAmountPercentageForDownPayment', 0, 'min'],
    ['disbursedAmountPercentageForDownPayment', 1, null],
    ['disbursedAmountPercentageForDownPayment', 100, null],
    ['disbursedAmountPercentageForDownPayment', 101, 'max'],
    ['disbursedAmountPercentageForDownPayment', 12.1234567, 'decimals'],
    ['delinquencyBucketId', '', null],
    // Fineract reads these as whole numbers
    ['repaymentEvery', 1.5, 'decimals'],
    ['graceOnPrincipalPayment', 1.5, 'decimals'],
    // The form has 12 repayments: grace must be shorter, the interest free
    // period at most as long
    ['graceOnPrincipalPayment', 11, null],
    ['graceOnPrincipalPayment', 12, 'repayments'],
    ['graceOnInterestPayment', 12, 'repayments'],
    ['interestFreePeriod', 12, null],
    ['interestFreePeriod', 13, 'repayments'],
  ])('%s = %s gives %s', (key, value, error) => {
    expect(fieldError(field(key), filled({ [key]: value }))).toBe(error)
  })
})

it('checks no repayments limit until the number of repayments is set', () => {
  expect(
    fieldError(
      field('graceOnPrincipalPayment'),
      filled({ numberOfRepayments: '', graceOnPrincipalPayment: 50 })
    )
  ).toBeNull()
})

describe('submitBlockers', () => {
  it('lets a filled form through', () => {
    expect(submitBlockers(TEMPLATE_STEPS, values())).toEqual([])
  })

  it('lists the steps with problems, in order', () => {
    expect(
      submitBlockers(
        TEMPLATE_STEPS,
        values({ form: filled({ name: '', principal: '' }) })
      )
    ).toEqual(['details', 'terms'])
  })

  it.each([
    ['the first day', semiMonthly(null, 20)],
    ['the second day', semiMonthly(5, null)],
    ['both days', semiMonthly(null, null)],
  ])('blocks a semi-monthly product missing %s', (_missing, days) => {
    expect(
      submitBlockers(TEMPLATE_STEPS, values({ form: filled(days) }))
    ).toEqual(['terms'])
  })

  it('lets a semi-monthly product with both days through', () => {
    expect(
      submitBlockers(
        TEMPLATE_STEPS,
        values({ form: filled(semiMonthly(5, 20)) })
      )
    ).toEqual([])
  })

  it.each([
    ['days', 0],
    ['weeks', 1],
    ['months', 2],
  ])('does not ask for due days when repaying in %s', (_unit, frequency) => {
    expect(
      submitBlockers(
        TEMPLATE_STEPS,
        values({
          form: filled({
            repaymentFrequencyType: frequency,
            firstRepaymentDayOfMonth: null,
            secondRepaymentDayOfMonth: null,
          }),
        })
      )
    ).toEqual([])
  })

  it('blocks a grace period as long as the loan, which Fineract refuses', () => {
    expect(
      submitBlockers(
        TEMPLATE_STEPS,
        values({ form: filled({ graceOnInterestPayment: 12 }) })
      )
    ).toEqual(['settings'])
  })

  it('blocks a payment allocation without a DEFAULT rule', () => {
    expect(submitBlockers(TEMPLATE_STEPS, values({ allocations: [] }))).toEqual(
      ['paymentAllocation']
    )
  })

  it('blocks cash accounting without its GL accounts', () => {
    expect(
      submitBlockers(TEMPLATE_STEPS, values({ shared: { accountingRule: 2 } }))
    ).toEqual(['accounting'])
  })
})

describe('stepStatus', () => {
  const state = (changes: Partial<WizardState>): WizardState => ({
    ...initialWizardState({ profile: 'personal', step: 'terms' }),
    ...changes,
  })

  // Terms is open in every case
  it.each<[string, StepId, Partial<WizardState>, boolean, string]>([
    ['the open step', 'terms', {}, true, 'current'],
    [
      'a step left without problems',
      'details',
      { visited: ['details'] },
      true,
      'done',
    ],
    ['a step not opened yet', 'details', {}, true, 'todo'],
    [
      'a step left with problems',
      'details',
      { visited: ['details'] },
      false,
      'attention',
    ],
    [
      'an unopened step with problems once Create was tried',
      'details',
      { submitAttempted: true },
      false,
      'attention',
    ],
    [
      'the open step with problems once Create was tried',
      'terms',
      { submitAttempted: true },
      false,
      'attention',
    ],
  ])('shows %s', (_case, id, changes, valid, status) => {
    expect(stepStatus(id, state(changes), valid)).toBe(status)
  })

  it('shows a step’s errors once it was left or Create was tried', () => {
    expect(showsStepErrors('details', state({}))).toBe(false)
    expect(showsStepErrors('details', state({ visited: ['details'] }))).toBe(
      true
    )
    expect(showsStepErrors('details', state({ submitAttempted: true }))).toBe(
      true
    )
  })
})

describe('stepFromUrl', () => {
  it.each([
    ['terms', 'terms'],
    ['review', 'review'],
    ['nope', 'details'],
    [null, 'details'],
  ])('opens %s as %s', (param, id) => {
    expect(stepFromUrl(param, TEMPLATE_STEPS)).toBe(id)
  })
})

describe('fieldOptions', () => {
  const template = {
    currencyOptions: [{ code: 'USD' }, { code: 'INR' }],
    transactionProcessingStrategyOptions: [
      { code: 'mifos-standard-strategy' },
      { code: ADVANCED },
    ],
    delinquencyBucketOptions: [
      { id: 3, name: 'Standard' },
      { id: 7, name: 'Strict' },
    ],
  } as unknown as GetLoanProductsTemplateResponse

  it('offers None, then the template’s delinquency buckets', () => {
    expect(
      fieldOptions(field('delinquencyBucketId'), filled(), template)
    ).toEqual(['', 3, 7])
  })

  it('offers the template’s currencies', () => {
    expect(fieldOptions(field('currencyCode'), filled(), template)).toEqual([
      'USD',
      'INR',
    ])
  })

  it('offers only the advanced strategy, the one Progressive allows', () => {
    expect(
      fieldOptions(
        field('transactionProcessingStrategyCode'),
        filled(),
        template
      )
    ).toEqual([ADVANCED])
  })

  it('offers second days after the first one', () => {
    expect(
      fieldOptions(
        field('secondRepaymentDayOfMonth'),
        filled({ firstRepaymentDayOfMonth: 27 }),
        template
      )
    ).toEqual([28, 29, 30, 31])
  })
})
