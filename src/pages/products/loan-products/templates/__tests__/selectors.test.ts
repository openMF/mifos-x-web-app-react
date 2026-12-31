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
  cycleReducer,
  NO_CYCLES,
} from '../../shared-steps/borrower-cycle/cycleModel'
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
  cycles: NO_CYCLES,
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
    ).toEqual(ids({}).filter(id => id !== 'paymentAllocation'))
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
    // Kept as typed: a number would turn these into another amount
    ['principal', '9000000000000.9999', 'precision'],
    ['principal', '12345678901234567890', 'precision'],
    ['inArrearsTolerance', '9000000000000.9999', 'precision'],
    ['inArrearsTolerance', '9000000000000.9999999', 'decimals'],
    ['inArrearsTolerance', '99999999999999.9999', 'max'],
    // Text is no number to check
    ['externalId', '12345678901234567890', null],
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

describe('Gold and Loan vs Securities fields', () => {
  /** A template's form with every required field filled. */
  const secured = (
    profile: 'gold' | 'loanAgainstSecurities',
    changes: Partial<FormState> = {}
  ): WizardValues =>
    values({
      profile,
      form: {
        ...initialStateFor(profile),
        name: 'Secured',
        shortName: 'SEC',
        currencyCode: 'USD',
        principal: 50000,
        interestRatePerPeriod: 12,
        ...changes,
      },
    })
  const settingsKeys = (
    profile: 'gold' | 'loanAgainstSecurities',
    changes: Partial<FormState> = {}
  ) =>
    visibleFields(
      step('settings'),
      secured(profile, changes).form,
      profile
    ).map(({ key }) => key)
  const GUARANTEE = [
    'mandatoryGuarantee',
    'minimumGuaranteeFromOwnFunds',
    'minimumGuaranteeFromGuarantor',
  ]

  it.each(['gold', 'loanAgainstSecurities'] as const)(
    'shows %s’s guarantee amounts only while funds are held',
    profile => {
      expect(settingsKeys(profile)).toContain('holdGuaranteeFunds')
      expect(settingsKeys(profile)).not.toEqual(
        expect.arrayContaining(GUARANTEE)
      )
      for (const key of GUARANTEE) {
        expect(settingsKeys(profile, { holdGuaranteeFunds: true })).toContain(
          key
        )
      }
    }
  )

  it('shows the arrears tolerance on Gold only', () => {
    expect(settingsKeys('gold')).toContain('inArrearsTolerance')
    expect(settingsKeys('loanAgainstSecurities')).not.toContain(
      'inArrearsTolerance'
    )
  })

  it('shows interest recalculation on Loan vs Securities only', () => {
    expect(settingsKeys('loanAgainstSecurities')).toContain(
      'isInterestRecalculationEnabled'
    )
    expect(settingsKeys('gold')).not.toContain('isInterestRecalculationEnabled')
  })

  it.each(['gold', 'loanAgainstSecurities'] as const)(
    'has no floating rates control on %s',
    profile => {
      expect(settingsKeys(profile)).not.toContain(
        'isLinkedToFloatingInterestRates'
      )
    }
  )

  it('lets both templates through as they start', () => {
    expect(submitBlockers(TEMPLATE_STEPS, secured('gold'))).toEqual([])
    expect(
      submitBlockers(TEMPLATE_STEPS, secured('loanAgainstSecurities'))
    ).toEqual([])
  })

  const held = (changes: Partial<FormState>): Partial<FormState> => ({
    holdGuaranteeFunds: true,
    mandatoryGuarantee: 100,
    minimumGuaranteeFromOwnFunds: null,
    minimumGuaranteeFromGuarantor: null,
    ...changes,
  })

  it.each<[string, Partial<FormState>]>([
    ['a blank mandatory guarantee', held({ mandatoryGuarantee: '' })],
    ['a negative mandatory guarantee', held({ mandatoryGuarantee: -1 })],
    [
      'a mandatory guarantee with 6 decimals',
      held({ mandatoryGuarantee: 10.123456 }),
    ],
    [
      'a negative minimum from own funds',
      held({ minimumGuaranteeFromOwnFunds: -5 }),
    ],
    [
      'a negative minimum from the guarantor',
      held({ minimumGuaranteeFromGuarantor: -5 }),
    ],
    [
      'a minimum past what a number holds',
      held({ minimumGuaranteeFromOwnFunds: 1e304 }),
    ],
    [
      'a guarantor minimum in exponent form',
      held({ minimumGuaranteeFromGuarantor: 1e21 }),
    ],
    [
      'minimums one unit above the largest mandatory guarantee',
      held({
        mandatoryGuarantee: 99_999_999_999_999,
        minimumGuaranteeFromOwnFunds: 99_999_999_999_999,
        minimumGuaranteeFromGuarantor: 0.00001,
      }),
    ],
    [
      'minimums above the mandatory guarantee',
      held({
        minimumGuaranteeFromOwnFunds: 60,
        minimumGuaranteeFromGuarantor: 40.00001,
      }),
    ],
  ])('blocks Settings for %s', (_name, changes) => {
    expect(submitBlockers(TEMPLATE_STEPS, secured('gold', changes))).toEqual([
      'settings',
    ])
  })

  it.each<[string, Partial<FormState>]>([
    ['no minimums', held({})],
    ['blank minimums', held({ minimumGuaranteeFromOwnFunds: '' })],
    [
      'minimums that add up to the mandatory guarantee',
      held({
        minimumGuaranteeFromOwnFunds: 60,
        minimumGuaranteeFromGuarantor: 40,
      }),
    ],
    [
      'decimal minimums that add up to it',
      held({
        mandatoryGuarantee: 0.3,
        minimumGuaranteeFromOwnFunds: 0.1,
        minimumGuaranteeFromGuarantor: 0.2,
      }),
    ],
    [
      'minimums equal to the largest mandatory guarantee',
      held({
        mandatoryGuarantee: 99_999_999_999_999,
        minimumGuaranteeFromOwnFunds: 99_999_999_999_999,
      }),
    ],
    ['5 decimals', held({ mandatoryGuarantee: 10.12345 })],
    ['a mandatory guarantee of 0', held({ mandatoryGuarantee: 0 })],
  ])('takes %s', (_name, changes) => {
    expect(
      submitBlockers(TEMPLATE_STEPS, secured('loanAgainstSecurities', changes))
    ).toEqual([])
  })

  it('checks no guarantee amount while funds are not held', () => {
    expect(
      submitBlockers(
        TEMPLATE_STEPS,
        secured('gold', {
          holdGuaranteeFunds: false,
          mandatoryGuarantee: '',
          minimumGuaranteeFromOwnFunds: -3,
        })
      )
    ).toEqual([])
  })

  it.each<[FormKey, number, string | null]>([
    ['mandatoryGuarantee', -1, 'min'],
    ['minimumGuaranteeFromOwnFunds', -1, 'min'],
    ['minimumGuaranteeFromGuarantor', -0.5, 'min'],
    ['inArrearsTolerance', -1, 'min'],
    ['mandatoryGuarantee', 10.123456, 'decimals'],
    ['inArrearsTolerance', 1.1234567, 'decimals'],
    ['minimumGuaranteeFromOwnFunds', 0, null],
    // Fineract stores these in DECIMAL(19, 5) and DECIMAL(19, 6) columns
    ['mandatoryGuarantee', 99_999_999_999_999, null],
    ['mandatoryGuarantee', 100_000_000_000_000, 'max'],
    ['inArrearsTolerance', 9_999_999_999_999, null],
    ['inArrearsTolerance', 10_000_000_000_000, 'max'],
  ])('%s = %s gives %s', (key, value, error) => {
    const form = secured('gold', held({ [key]: value })).form
    expect(fieldError(field(key), form)).toBe(error)
  })

  it('gives the sum error to the mandatory guarantee', () => {
    const form = secured('gold', {
      ...held({ mandatoryGuarantee: 10, minimumGuaranteeFromOwnFunds: 11 }),
    }).form
    expect(fieldError(field('mandatoryGuarantee'), form)).toBe('guaranteeSum')
    expect(fieldError(field('minimumGuaranteeFromOwnFunds'), form)).toBeNull()
  })

  it.each([1e304, 1e21, -3])(
    'leaves the sum to a minimum of %s, which has an error of its own',
    minimum => {
      const form = secured(
        'gold',
        held({ minimumGuaranteeFromOwnFunds: minimum })
      ).form
      expect(fieldError(field('mandatoryGuarantee'), form)).toBeNull()
      expect(
        fieldError(field('minimumGuaranteeFromOwnFunds'), form)
      ).not.toBeNull()
    }
  )

  it('reports a blank mandatory guarantee before the sum', () => {
    const form = secured('gold', held({ mandatoryGuarantee: '' })).form
    expect(fieldError(field('mandatoryGuarantee'), form)).toBe('required')
  })

  it.each<[string, Partial<FormState>]>([
    ['a negative tolerance', { inArrearsTolerance: -1 }],
    ['a tolerance with 7 decimals', { inArrearsTolerance: 1.1234567 }],
  ])('blocks Gold’s Settings for %s', (_name, changes) => {
    expect(submitBlockers(TEMPLATE_STEPS, secured('gold', changes))).toEqual([
      'settings',
    ])
  })

  it.each<[string, Partial<FormState>]>([
    ['a blank tolerance', { inArrearsTolerance: '' }],
    ['a tolerance of 0', { inArrearsTolerance: 0 }],
    ['6 decimals', { inArrearsTolerance: 1.123456 }],
  ])('takes %s on Gold', (_name, changes) => {
    expect(submitBlockers(TEMPLATE_STEPS, secured('gold', changes))).toEqual([])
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

describe.each(['home', 'mortgage'] as const)(
  'the tranche settings of the %s template',
  profile => {
    const property = (changes: Partial<FormState> = {}): WizardValues =>
      values({
        profile,
        form: {
          ...filled(),
          ...initialStateFor(profile),
          name: 'Property Loan',
          shortName: 'PRL',
          currencyCode: 'USD',
          principal: 2_500_000,
          interestRatePerPeriod: 9,
          ...changes,
        },
      })
    const errorOf = (key: FormKey, changes: Partial<FormState>) =>
      fieldError(field(key), property(changes).form)
    const cumulative: Partial<FormState> = {
      loanScheduleType: 'Cumulative',
      transactionProcessingStrategyCode: 'mifos-standard-strategy',
      interestCalculationPeriodType: 1,
      allowPartialPeriodInterestCalculation: false,
    }

    it('lets the starting setup through', () => {
      expect(submitBlockers(TEMPLATE_STEPS, property())).toEqual([])
    })

    it('refuses tranches with equal amortization, on the switch', () => {
      const equal = { isEqualAmortization: true }

      expect(errorOf('multiDisburseLoan', equal)).toBe(
        'tranchesWithEqualAmortization'
      )
      expect(submitBlockers(TEMPLATE_STEPS, property(equal))).toEqual([
        'settings',
      ])
      expect(
        submitBlockers(
          TEMPLATE_STEPS,
          property({ ...equal, multiDisburseLoan: false })
        )
      ).toEqual([])
    })

    it.each<[string, Partial<FormState>, string | null]>([
      ['interest for the whole period', {}, 'tranchesPeriod'],
      ['daily interest', { interestCalculationPeriodType: 0 }, null],
      [
        'interest for exact days',
        { allowPartialPeriodInterestCalculation: true },
        null,
      ],
      ['one disbursement', { multiDisburseLoan: false }, null],
      [
        'a Progressive schedule',
        {
          loanScheduleType: 'Progressive',
          transactionProcessingStrategyCode: ADVANCED,
        },
        null,
      ],
    ])('checks Cumulative tranches with %s', (_name, changes, error) => {
      expect(errorOf('multiDisburseLoan', { ...cumulative, ...changes })).toBe(
        error
      )
    })

    it.each<[FormState[FormKey], string | null]>([
      ['', null],
      [0, null],
      [-1, 'min'],
      [1.123456, null],
      [1.1234567, 'decimals'],
      ['9000000000000.9999', 'precision'],
      // DECIMAL(19, 6): 13 digits before the point
      [9_999_999_999_999, null],
      [10_000_000_000_000, 'max'],
    ])('checks a balance cap of %j: %s', (cap, error) => {
      expect(
        errorOf('outstandingLoanBalance', { outstandingLoanBalance: cap })
      ).toBe(error)
    })

    it('ignores the tranche settings while they are hidden', () => {
      expect(
        submitBlockers(
          TEMPLATE_STEPS,
          property({
            multiDisburseLoan: false,
            maxTrancheCount: '',
            outstandingLoanBalance: -1,
          })
        )
      ).toEqual([])
    })
  }
)

describe('the loan cycle step', () => {
  const jlg = (useBorrowerCycle: boolean) =>
    filled({ ...initialStateFor('jlg'), useBorrowerCycle, name: 'JLG' })
  const blankRows = cycleReducer(NO_CYCLES, { type: 'add', term: 'principal' })

  it('follows Terms, only while the terms vary by loan cycle', () => {
    const ids = (on: boolean) =>
      visibleSteps(TEMPLATE_STEPS, jlg(on)).map(({ id }) => id)

    expect(ids(true).slice(2, 4)).toEqual(['terms', 'borrowerCycle'])
    expect(ids(false)).not.toContain('borrowerCycle')
  })

  it('gives way to Terms for a link to it while it is hidden', () => {
    expect(
      shownStep(
        'borrowerCycle',
        TEMPLATE_STEPS,
        visibleSteps(TEMPLATE_STEPS, jlg(false))
      )
    ).toBe('terms')
  })

  it('stops Create only for a row that breaks a rule', () => {
    const steps = [step('borrowerCycle')]

    expect(submitBlockers(steps, values({ cycles: NO_CYCLES }))).toEqual([])
    expect(submitBlockers(steps, values({ cycles: blankRows }))).toEqual([
      'borrowerCycle',
    ])
  })
})
