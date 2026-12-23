/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import { ADVANCED_PAYMENT_ALLOCATION_STRATEGY as ADVANCED } from '../../loanScheduleRules'
import { INITIAL_FORM_STATE, type FormState } from '../config/formState'
import { buildPayload } from '../config/payload'
import { SEMI_MONTHLY_FREQUENCY_TYPE as SEMI_MONTHLY } from '../config/semiMonthly'
import { TEMPLATE_STEPS } from '../config/steps'
import {
  initialWizardState,
  wizardReducer,
  type WizardAction,
  type WizardState,
  type WizardTemplate,
} from '../wizard/wizardReducer'
// The default fields of a real Fineract loan product template
import templateDefaults from './fixtures/loanProductTemplateDefaults.json'
import wizardDefaults from './fixtures/personal-wizard-defaults.json'
import twoWheelerDefaults from './fixtures/two-wheeler-wizard-defaults.json'
import twoWheelerEdited from './fixtures/two-wheeler-edited.json'
import twoWheelerSemiMonthly from './fixtures/two-wheeler-semi-monthly.json'
import autoCumulative from './fixtures/auto-cumulative.json'
import autoDownPaymentOff from './fixtures/auto-down-payment-off.json'
import autoActualDays from './fixtures/auto-actual-days.json'
import autoEdited from './fixtures/auto-edited.json'
import consumerDurableEdited from './fixtures/consumer-durable-edited.json'
import recalculationOptions from './fixtures/interestRecalculationOptions.json'
import { visibleFields } from '../wizard/selectors'

const template = {
  ...templateDefaults,
  currencyOptions: [{ code: 'USD' }, { code: 'INR' }],
} as unknown as WizardTemplate

const start = () => initialWizardState({ profile: 'personal', step: 'details' })

const run = (...actions: WizardAction[]) =>
  actions.reduce(wizardReducer, start())

const set = (key: keyof FormState, value: FormState[keyof FormState]) =>
  ({ type: 'setField', key, value }) as const

describe('wizardReducer', () => {
  describe('templateLoaded', () => {
    it('fills the fields Personal shows from the template', () => {
      const { form } = run({
        type: 'templateLoaded',
        template: {
          ...template,
          principal: 25000,
          numberOfRepayments: 24,
          interestRatePerPeriod: 1.5,
          repaymentFrequencyType: { id: 1 },
          interestType: { id: 1 },
        },
      })

      expect(form).toMatchObject({
        currencyCode: 'USD',
        principal: 25000,
        numberOfRepayments: 24,
        interestRatePerPeriod: 1.5,
        repaymentFrequencyType: 1,
        interestType: 1,
        amortizationType: 1,
        interestCalculationPeriodType: 1,
      })
    })

    it('keeps the forced strategy, while hidden fields take the template’s', () => {
      const { form } = run({
        type: 'templateLoaded',
        template: {
          ...template,
          daysInYearType: { id: 1 },
          transactionProcessingStrategyCode: 'mifos-standard-strategy',
        } as WizardTemplate,
      })

      // As Angular's syncTemplateDefaults; the hidden default wins in the request
      expect(form.daysInYearType).toBe(1)
      expect(form.transactionProcessingStrategyCode).toBe(ADVANCED)
    })

    it('leaves principal and rate empty when the template has none', () => {
      const { form } = run({ type: 'templateLoaded', template })

      expect(form.principal).toBe('')
      expect(form.interestRatePerPeriod).toBe('')
      expect(form.numberOfRepayments).toBe(
        INITIAL_FORM_STATE.numberOfRepayments
      )
    })
  })

  describe('semi-monthly repayments', () => {
    it('repays every 1 on the semi-monthly frequency', () => {
      const { form } = run(
        set('repaymentEvery', 3),
        set('repaymentFrequencyType', SEMI_MONTHLY)
      )

      expect(form.repaymentEvery).toBe(1)
    })

    it('clears both days when the frequency leaves semi-monthly', () => {
      const { form } = run(
        set('repaymentFrequencyType', SEMI_MONTHLY),
        set('firstRepaymentDayOfMonth', 5),
        set('secondRepaymentDayOfMonth', 20),
        set('repaymentFrequencyType', 2)
      )

      expect(form.firstRepaymentDayOfMonth).toBeNull()
      expect(form.secondRepaymentDayOfMonth).toBeNull()
    })

    it.each([
      [20, null],
      [25, null],
      [10, 20],
    ])(
      'with a second day of 20, a first day of %i leaves the second as %s',
      (first, second) => {
        const { form } = run(
          set('repaymentFrequencyType', SEMI_MONTHLY),
          set('firstRepaymentDayOfMonth', 5),
          set('secondRepaymentDayOfMonth', 20),
          set('firstRepaymentDayOfMonth', first)
        )

        expect(form.secondRepaymentDayOfMonth).toBe(second)
      }
    )
  })

  describe('steps', () => {
    it('marks a step visited once it is left, and only once', () => {
      const state = run(
        { type: 'openStep', step: 'terms' },
        { type: 'openStep', step: 'details' },
        { type: 'openStep', step: 'terms' }
      )

      expect(state.currentStep).toBe('terms')
      expect(state.visited).toEqual(['details', 'terms'])
    })

    it('records a create attempt', () => {
      expect(run({ type: 'attemptSubmit' }).submitAttempted).toBe(true)
    })
  })

  it('never changes the state it is given', () => {
    const state = start()
    const snapshot = structuredClone(state)

    wizardReducer(state, set('repaymentFrequencyType', SEMI_MONTHLY))
    wizardReducer(state, { type: 'openStep', step: 'terms' })
    wizardReducer(state, { type: 'templateLoaded', template })

    expect(state).toEqual(snapshot)
  })

  // The whole path the page takes, from the template to the request fields,
  // held to what the Angular wizard sends for the same values
  it.each([
    ['personal', 'the wizard defaults', wizardDefaults],
    ['twoWheeler', 'the wizard defaults', twoWheelerDefaults],
    ['twoWheeler', 'an edited down payment and bucket', twoWheelerEdited],
    ['twoWheeler', 'a semi-monthly frequency', twoWheelerSemiMonthly],
    ['auto', 'a Cumulative schedule', autoCumulative],
    ['auto', 'down payment off', autoDownPaymentOff],
    ['auto', 'actual days with a custom strategy', autoActualDays],
    ['auto', 'edited schedule choices', autoEdited],
    [
      'consumerDurable',
      'top-up on, down payment off, daily interest',
      consumerDurableEdited,
    ],
  ] as const)(
    'builds Angular’s %s payload for %s typed into the wizard',
    (profile, _case, golden) => {
      const values = golden.state as FormState
      const typed = TEMPLATE_STEPS.flatMap(step =>
        visibleFields(step, values, profile)
      ).map(field => set(field.key, values[field.key]))

      const state: WizardState = [
        { type: 'templateLoaded', template } as WizardAction,
        ...typed,
      ].reduce(wizardReducer, initialWizardState({ profile, step: 'details' }))

      expect(buildPayload(state.form, profile, template)).toEqual(
        golden.payload
      )
    }
  )
})

describe('wizardReducer for Two Wheeler', () => {
  const loaded = (extra: Partial<WizardTemplate> = {}) =>
    wizardReducer(
      initialWizardState({ profile: 'twoWheeler', step: 'details' }),
      { type: 'templateLoaded', template: { ...template, ...extra } }
    ).form

  it('keeps its own starting values over the template’s', () => {
    expect(
      loaded({
        principal: 5000,
        numberOfRepayments: 12,
        interestRatePerPeriod: 1,
        interestRateFrequencyType: { id: 2 },
      })
    ).toMatchObject({
      principal: 80000,
      numberOfRepayments: 36,
      interestRatePerPeriod: 14,
      interestRateFrequencyType: 3,
      disbursedAmountPercentageForDownPayment: 20,
    })
  })

  it.each<[string, Partial<WizardTemplate>, FormState['delinquencyBucketId']]>([
    ['the bucket the template assigns', { delinquencyBucket: { id: 4 } }, 4],
    ['no bucket for an id of 0', { delinquencyBucket: { id: 0 } }, null],
    ['None without one', {}, ''],
  ])('starts the bucket on %s', (_case, extra, bucket) => {
    expect(loaded(extra).delinquencyBucketId).toBe(bucket)
  })
})

describe('wizardReducer for Education and Agriculture', () => {
  const loaded = (
    profile: 'education' | 'agriculture',
    extra: Partial<WizardTemplate> = {}
  ) =>
    wizardReducer(initialWizardState({ profile, step: 'details' }), {
      type: 'templateLoaded',
      template: { ...template, ...extra },
    }).form

  it.each([
    ['education', 'mifos-standard-strategy'],
    ['agriculture', 'principal-interest-penalties-fees-order-strategy'],
  ] as const)(
    'keeps %s on the Cumulative schedule with %s once the template loads',
    (profile, strategy) => {
      expect(
        loaded(profile, {
          loanScheduleType: { value: 'Progressive' },
          transactionProcessingStrategyCode: ADVANCED,
        })
      ).toMatchObject({
        loanScheduleType: 'Cumulative',
        transactionProcessingStrategyCode: strategy,
      })
    }
  )

  it('takes the template’s tranche count and NPA days, but a template’s own values win', () => {
    const fromTemplate = { maxTrancheCount: 5, overdueDaysForNPA: 60 }

    expect(loaded('education', fromTemplate)).toMatchObject({
      maxTrancheCount: 8,
      overdueDaysForNPA: 60,
    })
    expect(loaded('agriculture', fromTemplate)).toMatchObject({
      maxTrancheCount: 5,
      overdueDaysForNPA: 180,
    })
  })

  it('keeps Education’s multi-disburse on, as its request sends it, whatever the template says', () => {
    expect(loaded('education').multiDisburseLoan).toBe(true)
    expect(
      loaded('education', { multiDisburseLoan: false }).multiDisburseLoan
    ).toBe(true)
  })

  it('shows the tranche count the request sends when the template says no multi-disburse', () => {
    const form = loaded('education', { multiDisburseLoan: false })
    const settings = TEMPLATE_STEPS.find(step => step.id === 'settings')!

    expect(
      visibleFields(settings, form, 'education').map(field => field.key)
    ).toContain('maxTrancheCount')
    expect(buildPayload(form, 'education')).toMatchObject({
      multiDisburseLoan: true,
      maxTrancheCount: 8,
    })
  })
})

describe('wizardReducer for a template that chooses its schedule', () => {
  const STANDARD = 'mifos-standard-strategy'
  const loaded = () =>
    wizardReducer(initialWizardState({ profile: 'auto', step: 'details' }), {
      type: 'templateLoaded',
      template: {
        ...template,
        transactionProcessingStrategyOptions: [
          { code: 'creocore-strategy' },
          { code: STANDARD },
          { code: ADVANCED },
        ],
      } as unknown as WizardTemplate,
    })
  const after = (...actions: WizardAction[]) =>
    actions.reduce(wizardReducer, loaded()).form

  it('keeps the template’s strategies to offer', () => {
    expect(loaded().strategies).toEqual([
      'creocore-strategy',
      STANDARD,
      ADVANCED,
    ])
  })

  it('starts Progressive on the advanced strategy', () => {
    expect(loaded().form).toMatchObject({
      loanScheduleType: 'Progressive',
      transactionProcessingStrategyCode: ADVANCED,
    })
  })

  it('moves to the first strategy Cumulative offers, and back for Progressive', () => {
    expect(
      after(set('loanScheduleType', 'Cumulative'))
        .transactionProcessingStrategyCode
    ).toBe('creocore-strategy')
    expect(
      after(
        set('loanScheduleType', 'Cumulative'),
        set('loanScheduleType', 'Progressive')
      ).transactionProcessingStrategyCode
    ).toBe(ADVANCED)
  })

  it('keeps a strategy the new schedule type still offers', () => {
    expect(
      after(
        set('loanScheduleType', 'Cumulative'),
        set('transactionProcessingStrategyCode', STANDARD),
        set('loanScheduleType', 'Cumulative')
      ).transactionProcessingStrategyCode
    ).toBe(STANDARD)
  })

  it('moves the strategy only when the schedule type changes', () => {
    expect(
      after(set('transactionProcessingStrategyCode', STANDARD))
        .transactionProcessingStrategyCode
    ).toBe(STANDARD)
  })

  it('turns partial period interest off when leaving "Same as repayment period"', () => {
    const form = after(
      set('allowPartialPeriodInterestCalculation', true),
      set('interestCalculationPeriodType', 0)
    )

    expect(form.allowPartialPeriodInterestCalculation).toBe(false)
    expect(
      after(
        set('interestCalculationPeriodType', 0),
        set('interestCalculationPeriodType', 1)
      ).allowPartialPeriodInterestCalculation
    ).toBe(false)
  })

  it('seeds the schedule choices from the template', () => {
    const { form } = wizardReducer(
      initialWizardState({ profile: 'consumerDurable', step: 'details' }),
      {
        type: 'templateLoaded',
        template: {
          ...template,
          isEqualAmortization: true,
          canUseForTopup: true,
          principalThresholdForLastInstallment: 12,
          loanScheduleProcessingType: { value: 'Vertical' },
          daysInYearCustomStrategy: { id: 'FEB_29_PERIOD_ONLY' },
        } as WizardTemplate,
      }
    )

    expect(form).toMatchObject({
      isEqualAmortization: true,
      canUseForTopup: true,
      principalThresholdForLastInstallment: 12,
      daysInYearCustomStrategy: 'FEB_29_PERIOD_ONLY',
      // Consumer Durable's own starting values win over the template's
      loanScheduleProcessingType: 'Horizontal',
      daysInYearType: 360,
    })
  })
})

describe('wizardReducer with interest recalculation', () => {
  const autoStart = () =>
    initialWizardState({ profile: 'auto', step: 'settings' })
  const loaded = (extra: object = {}) =>
    wizardReducer(autoStart(), {
      type: 'templateLoaded',
      template: {
        ...template,
        ...recalculationOptions,
        ...extra,
      } as unknown as WizardTemplate,
    })

  it('keeps the template’s recalculation options', () => {
    const { recalculationOptions: kept } = loaded()

    expect(kept.rescheduleStrategyTypeOptions.map(option => option.id)).toEqual(
      [3, 2, 1, 4]
    )
    expect(kept.interestRecalculationDayOfWeekTypeOptions).toHaveLength(7)
  })

  it('starts a template that has recalculation on with a complete setup', () => {
    const { form } = loaded({ isInterestRecalculationEnabled: true })

    expect(form).toMatchObject({
      isInterestRecalculationEnabled: true,
      preClosureInterestCalculationStrategy: 1,
      rescheduleStrategyMethod: 4,
      interestRecalculationCompoundingMethod: 0,
      recalculationRestFrequencyType: 1,
    })
  })

  it('moves a Progressive reschedule strategy when recalculation comes back on Cumulative', () => {
    const { form } = [
      set('isInterestRecalculationEnabled', true),
      set('isInterestRecalculationEnabled', false),
      set('loanScheduleType', 'Cumulative'),
      set('isInterestRecalculationEnabled', true),
    ].reduce(wizardReducer, loaded())

    expect(form.rescheduleStrategyMethod).toBe(3)
  })

  it('keeps a reschedule strategy the schedule type takes', () => {
    const { form } = [
      set('isInterestRecalculationEnabled', true),
      set('loanScheduleType', 'Cumulative'),
      set('rescheduleStrategyMethod', 1),
      set('isInterestRecalculationEnabled', false),
      set('isInterestRecalculationEnabled', true),
    ].reduce(wizardReducer, loaded())

    expect(form.rescheduleStrategyMethod).toBe(1)
  })

  it('fills nothing it has no options for', () => {
    const { form } = wizardReducer(autoStart(), {
      type: 'templateLoaded',
      template: { ...template, isInterestRecalculationEnabled: true },
    } as WizardAction)

    expect(form.isInterestRecalculationEnabled).toBe(true)
    expect(form.preClosureInterestCalculationStrategy).toBe('')
    expect(form.rescheduleStrategyMethod).toBe('')
  })
})

describe('wizardReducer for Home and Mortgage', () => {
  const load = (changes: Partial<WizardTemplate> = {}) =>
    wizardReducer(initialWizardState({ profile: 'home', step: 'details' }), {
      type: 'templateLoaded',
      template: { ...template, ...changes },
    })

  it('starts with tranches on, whatever the template says', () => {
    expect(
      load({ multiDisburseLoan: false, maxTrancheCount: 9 }).form
    ).toMatchObject({
      multiDisburseLoan: true,
      maxTrancheCount: 4,
      outstandingLoanBalance: 100000,
      disallowExpectedDisbursements: true,
      allowFullTermForTranche: false,
    })
  })

  it('takes the template’s full term for tranches', () => {
    expect(
      load({ allowFullTermForTranche: true }).form.allowFullTermForTranche
    ).toBe(true)
  })

  it('keeps the tranche count and the cap for when tranches come back on', () => {
    const { form } = [
      set('maxTrancheCount', 6),
      set('outstandingLoanBalance', 5_000_000),
      set('multiDisburseLoan', false),
      set('multiDisburseLoan', true),
    ].reduce(wizardReducer, load())

    expect(form).toMatchObject({
      maxTrancheCount: 6,
      outstandingLoanBalance: 5_000_000,
    })
  })
})
