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
  type AllocationState,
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
  shownStep,
  stepStatus,
  submitBlockers,
  visibleFields,
  visibleSteps,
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

describe('visibleFields for a template that chooses its schedule', () => {
  const auto = (changes: Partial<FormState> = {}) =>
    visibleFields(
      step('settings'),
      { ...initialStateFor('auto'), ...changes },
      'auto'
    ).map(f => f.key)
  const cumulative = {
    loanScheduleType: 'Cumulative',
    transactionProcessingStrategyCode: 'mifos-standard-strategy',
  }

  it('asks for the custom days in year strategy only with the advanced strategy and actual days', () => {
    expect(auto({ daysInYearType: 1 })).toContain('daysInYearCustomStrategy')
    expect(auto({ daysInYearType: 365 })).not.toContain(
      'daysInYearCustomStrategy'
    )
    expect(auto({ ...cumulative, daysInYearType: 1 })).not.toContain(
      'daysInYearCustomStrategy'
    )
  })

  it('offers the processing type only with the advanced strategy', () => {
    expect(auto()).toContain('loanScheduleProcessingType')
    expect(auto(cumulative)).not.toContain('loanScheduleProcessingType')
  })

  it('offers partial period interest only for "Same as repayment period"', () => {
    expect(auto()).toContain('allowPartialPeriodInterestCalculation')
    expect(auto({ interestCalculationPeriodType: 0 })).not.toContain(
      'allowPartialPeriodInterestCalculation'
    )
  })

  it('shows the down payment details only while down payment is on', () => {
    const dependents = [
      'disbursedAmountPercentageForDownPayment',
      'enableAutoRepaymentForDownPayment',
    ]

    expect(auto()).toEqual(expect.arrayContaining(dependents))
    for (const key of dependents) {
      expect(auto({ enableDownPayment: false })).not.toContain(key)
    }
  })
})

describe('visibleSteps', () => {
  const ids = (changes: Partial<FormState>) =>
    visibleSteps(TEMPLATE_STEPS, filled(changes)).map(s => s.id)

  it('shows Payment Allocation only with the advanced strategy', () => {
    expect(ids({})).toContain('paymentAllocation')
    expect(
      ids({ transactionProcessingStrategyCode: 'mifos-standard-strategy' })
    ).toEqual(
      TEMPLATE_STEPS.map(s => s.id).filter(id => id !== 'paymentAllocation')
    )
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
    // Fineract stores these in a SMALLINT column
    ['numberOfRepayments', 32_767, null],
    ['numberOfRepayments', 32_768, 'max'],
    ['repaymentEvery', 32_767, null],
    ['repaymentEvery', 32_768, 'max'],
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

it.each<[FormKey, number, string | null]>([
  ['graceOnPrincipalPayment', 32_766, null],
  ['graceOnPrincipalPayment', 32_767, 'repayments'],
  ['graceOnInterestPayment', 32_767, 'repayments'],
  ['interestFreePeriod', 32_767, null],
  ['interestFreePeriod', 32_768, 'repayments'],
])(
  'keeps %s = %s within the most repayments Fineract stores: %s',
  (key, value, error) => {
    expect(
      fieldError(
        field(key),
        filled({ numberOfRepayments: 32_767, [key]: value })
      )
    ).toBe(error)
  }
)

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

  it.each<[string, Partial<FormState>]>([
    ['repayments', { numberOfRepayments: 32_768 }],
    ['repayment periods', { repaymentEvery: 32_768 }],
  ])('blocks Terms with more %s than Fineract stores', (_name, changes) => {
    expect(
      submitBlockers(TEMPLATE_STEPS, values({ form: filled(changes) }))
    ).toEqual(['terms'])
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

  it.each([
    [-1, ['settings']],
    [0, []],
    [100, []],
    [101, ['settings']],
  ])(
    'takes a last installment threshold of %j within 0 to 100',
    (threshold, blocked) => {
      expect(
        submitBlockers(
          TEMPLATE_STEPS,
          values({
            profile: 'auto',
            form: {
              ...filled(),
              ...initialStateFor('auto'),
              name: 'Auto Loan',
              shortName: 'AL1',
              currencyCode: 'USD',
              principal: 500000,
              interestRatePerPeriod: 10,
              principalThresholdForLastInstallment: threshold,
            },
          })
        )
      ).toEqual(blocked)
    }
  )

  it('checks the allocation order against the form’s processing type', () => {
    // A due rule ahead of the past due ones: Horizontal refuses mixed due types
    const mixed: AllocationState = initialAllocations(allocationTemplate).map(
      tab => ({
        ...tab,
        order: [
          'DUE_PENALTY',
          ...PAYMENT_RULES.filter(rule => rule !== 'DUE_PENALTY'),
        ],
      })
    )
    const blockers = (processing: string) =>
      submitBlockers(
        TEMPLATE_STEPS,
        values({
          form: filled({ loanScheduleProcessingType: processing }),
          allocations: mixed,
        })
      )

    expect(blockers('Horizontal')).toEqual(['paymentAllocation'])
    expect(blockers('Vertical')).toEqual([])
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

describe('submitBlockers with interest recalculation', () => {
  /** Auto with recalculation on as it starts, which Fineract takes. */
  const recalculating = (changes: Partial<FormState> = {}): WizardValues =>
    values({
      profile: 'auto',
      form: {
        ...filled(),
        ...initialStateFor('auto'),
        name: 'Auto Loan',
        shortName: 'AL1',
        currencyCode: 'USD',
        principal: 500000,
        interestRatePerPeriod: 10,
        interestCalculationPeriodType: 0,
        isInterestRecalculationEnabled: true,
        preClosureInterestCalculationStrategy: 1,
        rescheduleStrategyMethod: 4,
        interestRecalculationCompoundingMethod: 0,
        recalculationRestFrequencyType: 1,
        ...changes,
      },
    })
  const compounding = {
    interestRecalculationCompoundingMethod: 1,
    recalculationCompoundingFrequencyType: 4,
    recalculationCompoundingFrequencyInterval: 1,
  }

  it('lets the starting setup through', () => {
    expect(submitBlockers(TEMPLATE_STEPS, recalculating())).toEqual([])
    expect(submitBlockers(TEMPLATE_STEPS, recalculating(compounding))).toEqual(
      []
    )
  })

  it('takes intervals up to 32,767, the most Fineract stores', () => {
    expect(
      submitBlockers(
        TEMPLATE_STEPS,
        recalculating({
          ...compounding,
          recalculationCompoundingFrequencyInterval: 32_767,
          recalculationRestFrequencyType: 2,
          recalculationRestFrequencyInterval: 32_767,
        })
      )
    ).toEqual([])
  })

  it.each<[string, Partial<FormState>]>([
    ['equal amortization', { isEqualAmortization: true }],
    [
      'interest calculated monthly without partial periods',
      {
        interestCalculationPeriodType: 1,
        allowPartialPeriodInterestCalculation: false,
      },
    ],
    [
      'compounding that is not the repayment frequency',
      { ...compounding, recalculationCompoundingFrequencyType: 3 },
    ],
    [
      'a compounding interval that is not a multiple of "repaid every"',
      { ...compounding, repaymentEvery: 2 },
    ],
    [
      'a shown interval left blank',
      {
        recalculationRestFrequencyType: 2,
        recalculationRestFrequencyInterval: '',
      },
    ],
    [
      'an interval past what Fineract stores',
      {
        recalculationRestFrequencyType: 2,
        recalculationRestFrequencyInterval: 32_768,
      },
    ],
    [
      'a compounding interval past what Fineract stores',
      { ...compounding, recalculationCompoundingFrequencyInterval: 32_768 },
    ],
    [
      'a shown interval of 0',
      {
        recalculationRestFrequencyType: 2,
        recalculationRestFrequencyInterval: 0,
      },
    ],
  ])('blocks Settings for %s', (_name, changes) => {
    expect(submitBlockers(TEMPLATE_STEPS, recalculating(changes))).toEqual([
      'settings',
    ])
  })

  it('ignores the hidden recalculation fields', () => {
    expect(
      submitBlockers(
        TEMPLATE_STEPS,
        recalculating({
          recalculationRestFrequencyInterval: '',
          recalculationCompoundingFrequencyInterval: 3,
          isInterestRecalculationEnabled: false,
          rescheduleStrategyMethod: '',
        })
      )
    ).toEqual([])
  })
})

describe('Education and Agriculture fields', () => {
  /** A template's form with every required field filled. */
  const pinned = (
    profile: 'education' | 'agriculture',
    changes: Partial<FormState> = {}
  ): WizardValues =>
    values({
      profile,
      form: {
        ...initialStateFor(profile),
        name: 'Pinned',
        shortName: 'PIN',
        currencyCode: 'USD',
        ...changes,
      },
    })
  const settingsKeys = (
    profile: 'education' | 'agriculture',
    changes: Partial<FormState> = {}
  ) =>
    visibleFields(step('settings'), pinned(profile, changes).form, profile).map(
      ({ key }) => key
    )

  it('shows the tranche count only while multi-disburse is on', () => {
    expect(settingsKeys('education')).toContain('maxTrancheCount')
    expect(
      settingsKeys('education', { multiDisburseLoan: false })
    ).not.toContain('maxTrancheCount')
  })

  it('lets both templates through as they start', () => {
    expect(submitBlockers(TEMPLATE_STEPS, pinned('education'))).toEqual([])
    expect(submitBlockers(TEMPLATE_STEPS, pinned('agriculture'))).toEqual([])
  })

  it.each<[string, Partial<FormState>]>([
    ['1 tranche', { maxTrancheCount: 1 }],
    ['a blank tranche count', { maxTrancheCount: '' }],
    ['a part tranche', { maxTrancheCount: 2.5 }],
    ['more tranches than Fineract stores', { maxTrancheCount: 2_147_483_648 }],
  ])('blocks Education’s Settings for %s', (_name, changes) => {
    expect(
      submitBlockers(TEMPLATE_STEPS, pinned('education', changes))
    ).toEqual(['settings'])
  })

  it('takes 2 tranches', () => {
    expect(
      submitBlockers(
        TEMPLATE_STEPS,
        pinned('education', { maxTrancheCount: 2 })
      )
    ).toEqual([])
  })

  it.each<[string, Partial<FormState>]>([
    ['blank days overdue before NPA', { overdueDaysForNPA: '' }],
    ['negative days', { overdueDaysForNPA: -1 }],
    ['more days than Fineract stores', { overdueDaysForNPA: 32_768 }],
  ])('blocks Agriculture’s Settings for %s', (_name, changes) => {
    expect(
      submitBlockers(TEMPLATE_STEPS, pinned('agriculture', changes))
    ).toEqual(['settings'])
  })

  it.each([0, 32_767])('takes %i days overdue before NPA', days => {
    expect(
      submitBlockers(
        TEMPLATE_STEPS,
        pinned('agriculture', { overdueDaysForNPA: days })
      )
    ).toEqual([])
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

describe('shownStep', () => {
  it.each([
    ['terms', 'terms'],
    ['review', 'review'],
    ['nope', 'details'],
    [null, 'details'],
  ])('opens %s as %s while every step shows', (param, id) => {
    expect(shownStep(param, TEMPLATE_STEPS, TEMPLATE_STEPS)).toBe(id)
  })

  it('gives a step that stopped showing to the nearest one before it', () => {
    const shown = TEMPLATE_STEPS.filter(step => step.id !== 'paymentAllocation')
    const before =
      TEMPLATE_STEPS[
        TEMPLATE_STEPS.findIndex(step => step.id === 'paymentAllocation') - 1
      ].id
    expect(shownStep('paymentAllocation', TEMPLATE_STEPS, shown)).toBe(before)
  })
})

describe('fieldOptions', () => {
  const template = {
    rescheduleStrategyTypeOptions: [1, 2, 3, 4].map(id => ({ id })),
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

  it('offers the template’s other strategies for a Cumulative schedule', () => {
    expect(
      fieldOptions(
        field('transactionProcessingStrategyCode'),
        filled({ loanScheduleType: 'Cumulative' }),
        template
      )
    ).toEqual(['mifos-standard-strategy'])
  })

  it('offers the advanced strategy for Progressive even when the template lacks it', () => {
    expect(
      fieldOptions(field('transactionProcessingStrategyCode'), filled(), {
        transactionProcessingStrategyOptions: [
          { code: 'mifos-standard-strategy' },
        ],
      } as unknown as GetLoanProductsTemplateResponse)
    ).toEqual([ADVANCED])
  })

  it('offers the template’s custom days in year strategies', () => {
    expect(
      fieldOptions(field('daysInYearCustomStrategy'), filled(), {
        daysInYearCustomStrategyOptions: [
          { id: 'FULL_LEAP_YEAR', value: 'Full Leap Year' },
          { id: 'FEB_29_PERIOD_ONLY', value: 'Feb 29 Period Only' },
        ],
      } as unknown as GetLoanProductsTemplateResponse)
    ).toEqual(['FULL_LEAP_YEAR', 'FEB_29_PERIOD_ONLY'])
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

  it('offers the reschedule strategies the schedule type takes', () => {
    const reschedule = field('rescheduleStrategyMethod')

    expect(fieldOptions(reschedule, filled(), template)).toEqual([4])
    expect(
      fieldOptions(
        reschedule,
        filled({ loanScheduleType: 'Cumulative' }),
        template
      )
    ).toEqual([1, 2, 3])
  })
})
