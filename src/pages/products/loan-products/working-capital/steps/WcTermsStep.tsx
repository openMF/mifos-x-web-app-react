/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useFormText } from './useFormText'
import {
  FALLBACK_STRATEGIES,
  termsErrors,
  type PaymentStrategy,
} from '../workingCapitalProductFormUtils'
import { ChoiceField, TextField } from './FormField'
import type { StepProps } from './WcDetailsStep'

/** The pricing fields of each strategy: minimum, default, maximum */
const PRICING = {
  TPV: ['minPeriodPaymentRate', 'periodPaymentRate', 'maxPeriodPaymentRate'],
  ANNUAL_EIR: ['minAnnualEir', 'annualEir', 'maxAnnualEir'],
  PAYMENT_AMOUNT: ['minPaymentAmount', 'paymentAmount', 'maxPaymentAmount'],
} as const

const WcTermsStep = ({ form, update, template, showErrors }: StepProps) => {
  const errors = showErrors ? termsErrors(form) : {}
  const label = useFormText('terms')
  const strategies = template.paymentAmountCalculationStrategyOptions?.length
    ? template.paymentAmountCalculationStrategyOptions.map(o => ({
        id: o.id,
        name: o.value,
      }))
    : FALLBACK_STRATEGIES.map(s => ({ id: s.id, name: s.value }))
  const strategy = PRICING[form.strategy as PaymentStrategy] ?? PRICING.TPV
  const discountRequired = form.strategy !== 'TPV'
  const money = (key: 'minPrincipal' | 'principal' | 'maxPrincipal') => (
    <TextField
      key={key}
      label={label(key)}
      required={key === 'principal'}
      type="number"
      min="1"
      step="any"
      value={form[key]}
      onChange={value => update({ [key]: value })}
      error={errors[key]}
    />
  )
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col md:flex-row gap-6">
        {money('minPrincipal')}
        {money('principal')}
        {money('maxPrincipal')}
      </div>

      <ChoiceField
        label={label('paymentAmountCalculationStrategy')}
        required
        placeholder={label('strategyPlaceholder')}
        value={form.strategy}
        onChange={value => update({ strategy: value })}
        options={strategies}
        error={errors.paymentAmountCalculationStrategy}
        className="w-full md:w-[48%] space-y-2"
      />

      {/* Only the group of the chosen strategy; the others are not sent */}
      <div className="flex flex-col md:flex-row gap-6">
        {strategy.map((key, i) => (
          <TextField
            key={`${form.strategy}:${key}`}
            label={label(key)}
            required={i === 1}
            type="text"
            value={form[key]}
            onChange={value => update({ [key]: value })}
            error={errors[key]}
          />
        ))}
      </div>

      <div className="md:w-[48%]">
        <TextField
          label={label('discount')}
          required={discountRequired}
          type="number"
          min="0"
          step="any"
          value={form.discount}
          onChange={discount => update({ discount })}
          error={errors.discount}
        />
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <TextField
          label={label('repaymentEvery')}
          required
          type="number"
          min="1"
          value={form.repaymentEvery}
          onChange={repaymentEvery => update({ repaymentEvery })}
          error={errors.repaymentEvery}
        />
        <ChoiceField
          label={label('repaymentFrequencyType')}
          required
          placeholder={label('frequencyPlaceholder')}
          value={form.repaymentFrequencyType}
          onChange={repaymentFrequencyType =>
            update({ repaymentFrequencyType })
          }
          options={(template.periodFrequencyTypeOptions ?? []).map(o => ({
            id: o.id,
            name: o.value,
          }))}
          error={errors.repaymentFrequencyType}
        />
      </div>
    </div>
  )
}

export default WcTermsStep
