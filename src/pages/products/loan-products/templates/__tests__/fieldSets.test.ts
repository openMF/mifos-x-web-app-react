/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import type { FormState } from '../config/formState'
import type { TemplateProfile } from '../config/profiles'
import { TEMPLATE_STEPS } from '../config/steps'
import { visibleFields, visibleSteps } from '../wizard/selectors'
import {
  initialWizardState,
  wizardReducer,
  type WizardAction,
  type WizardTemplate,
} from '../wizard/wizardReducer'
import templateDefaults from './fixtures/loanProductTemplateDefaults.json'
// tenant2's interest recalculation options, as Angular loaded them
import recalculationOptions from './fixtures/interestRecalculationOptions.json'
// What the Angular wizard shows for each template once a real Fineract
// template has loaded, then after each edit below: its visibleSteps, each
// field step's visibleFields, and the schedule values the form holds
import angularFieldSets from './fixtures/visible-fields.json'

/** The Fineract template Angular loaded, by the parts these values read. */
const template = {
  ...templateDefaults,
  ...recalculationOptions,
  currencyOptions: [{ code: 'USD' }],
  transactionProcessingStrategyOptions: [
    'creocore-strategy',
    'early-repayment-strategy',
    'mifos-standard-strategy',
    'advanced-payment-allocation-strategy',
  ].map(code => ({ code })),
  daysInYearCustomStrategyOptions: [
    { id: 'FULL_LEAP_YEAR', value: 'Full Leap Year' },
    { id: 'FEB_29_PERIOD_ONLY', value: 'Feb 29 Period Only' },
  ],
  canUseForTopup: false,
  isEqualAmortization: false,
} as unknown as WizardTemplate

const RECALCULATION_ON = { isInterestRecalculationEnabled: true }

/** Angular's edits, made one after another as a user makes them. */
const EDITS: Record<string, Partial<FormState>[]> = {
  default: [],
  semiMonthly: [{ repaymentFrequencyType: 6 }],
  cumulative: [{ loanScheduleType: 'Cumulative' }],
  cumulativeThenProgressive: [
    { loanScheduleType: 'Cumulative' },
    { loanScheduleType: 'Progressive' },
  ],
  downPaymentOff: [{ enableDownPayment: false }],
  actualDays: [{ daysInYearType: 1 }],
  dailyInterest: [{ interestCalculationPeriodType: 0 }],
  recalculationOn: [RECALCULATION_ON],
  restWeekly: [RECALCULATION_ON, { recalculationRestFrequencyType: 3 }],
  restMonthly: [RECALCULATION_ON, { recalculationRestFrequencyType: 4 }],
  restMonthlyOnDay: [
    RECALCULATION_ON,
    { recalculationRestFrequencyType: 4 },
    { recalculationRestFrequencyNthDayType: -2 },
  ],
  compoundingInterestMonthly: [
    RECALCULATION_ON,
    { interestRecalculationCompoundingMethod: 1 },
    { recalculationCompoundingFrequencyType: 4 },
  ],
  recalculationThenCumulative: [
    RECALCULATION_ON,
    { loanScheduleType: 'Cumulative' },
  ],
  recalculationOnThenOff: [
    RECALCULATION_ON,
    { isInterestRecalculationEnabled: false },
  ],
  multiDisburseOff: [{ multiDisburseLoan: false }],
  tranchesAndGrace: [{ maxTrancheCount: 3 }, { graceOnPrincipalPayment: 12 }],
  bulletEdited: [
    { numberOfRepayments: 2 },
    { repaymentEvery: 6 },
    { overdueDaysForNPA: 360 },
  ],
  guaranteeOn: [
    { holdGuaranteeFunds: true },
    { mandatoryGuarantee: 100 },
    { minimumGuaranteeFromOwnFunds: 20 },
    { minimumGuaranteeFromGuarantor: 30 },
  ],
  toleranceEdited: [{ inArrearsTolerance: 25 }],
  tranchesEdited: [
    { outstandingLoanBalance: 5_000_000 },
    { allowFullTermForTranche: true },
    { disallowExpectedDisbursements: false },
  ],
  fullTermThenOffAndOn: [
    { allowFullTermForTranche: true },
    { multiDisburseLoan: false },
    { multiDisburseLoan: true },
  ],
  fullTermThenCumulative: [
    { allowFullTermForTranche: true },
    { loanScheduleType: 'Cumulative' },
  ],
  loanCycleOff: [{ useBorrowerCycle: false }],
}

/**
 * A field Angular shows that the port leaves to a later PR: the floating rates
 * link, which Auto, Loan vs Securities, Home and Mortgage show.
 */
const NOT_YET_PORTED = ['isLinkedToFloatingInterestRates']

const SCHEDULE_VALUES = Object.keys(
  angularFieldSets.personal.default.values
) as (keyof FormState)[]

const shownAfter = (profile: TemplateProfile, edits: Partial<FormState>[]) => {
  const actions: WizardAction[] = [
    { type: 'templateLoaded', template },
    ...edits.flatMap(edit =>
      Object.entries(edit).map(
        ([key, value]) => ({ type: 'setField', key, value }) as WizardAction
      )
    ),
  ]
  const { form } = actions.reduce(
    wizardReducer,
    initialWizardState({ profile, step: 'details' })
  )
  return {
    steps: visibleSteps(TEMPLATE_STEPS, form).map(step => step.id),
    fields: Object.fromEntries(
      TEMPLATE_STEPS.filter(step => step.kind === 'fields').map(step => [
        step.id,
        visibleFields(step, form, profile).map(field => field.key),
      ])
    ),
    values: Object.fromEntries(SCHEDULE_VALUES.map(key => [key, form[key]])),
  }
}

type AngularScenario = keyof (typeof angularFieldSets)['personal']

/**
 * What Angular shows, less what the port leaves to a later PR, and with the
 * loan cycle option at the end of Terms: Angular has it on Currency, away from
 * the step it opens.
 */
const asPorted = (
  angular: (typeof angularFieldSets)[TemplateProfile][AngularScenario]
) => {
  const { currency, terms } = angular.fields
  const cycleOption = currency.filter(key => key === 'useBorrowerCycle')
  const fields = {
    ...angular.fields,
    currency: currency.filter(key => key !== 'useBorrowerCycle'),
    terms: [...terms, ...cycleOption],
  }
  return {
    ...angular,
    fields: Object.fromEntries(
      Object.entries(fields).map(([step, keys]) => [
        step,
        keys.filter(key => !NOT_YET_PORTED.includes(key)),
      ])
    ),
  }
}

describe('what each template shows', () => {
  describe.each([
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
  ] as const)('the %s template', profile => {
    it.each(Object.keys(EDITS))('matches Angular for %s', scenario => {
      const angular = angularFieldSets[profile][scenario as AngularScenario]

      expect(shownAfter(profile, EDITS[scenario])).toEqual(asPorted(angular))
    })
  })
})

describe('TEMPLATE_STEPS', () => {
  it('gives every select its options, either listed or from the template', () => {
    const selects = TEMPLATE_STEPS.flatMap(step => step.fields).filter(
      field => field.type === 'select'
    )

    expect(
      selects.filter(
        field => !field.optionsFrom && !(field.options && field.options.length)
      )
    ).toEqual([])
  })

  it('uses unique step ids', () => {
    const ids = TEMPLATE_STEPS.map(step => step.id)

    expect(new Set(ids).size).toBe(ids.length)
  })
})
