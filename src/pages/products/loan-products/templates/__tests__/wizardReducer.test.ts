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

    it('leaves hidden fields and the advanced strategy alone', () => {
      const { form } = run({
        type: 'templateLoaded',
        template: {
          ...template,
          daysInYearType: { id: 1 },
          transactionProcessingStrategyCode: 'mifos-standard-strategy',
        } as WizardTemplate,
      })

      expect(form.daysInYearType).toBe(INITIAL_FORM_STATE.daysInYearType)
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
  it('builds Angular’s payload when its values are typed into the wizard', () => {
    const golden = wizardDefaults.state as FormState
    const shown = TEMPLATE_STEPS.flatMap(step => step.fields).map(f => f.key)

    const state: WizardState = run(
      { type: 'templateLoaded', template },
      ...shown.map(key => set(key, golden[key]))
    )

    expect(buildPayload(state.form, 'personal', template)).toEqual(
      wizardDefaults.payload
    )
  })
})
