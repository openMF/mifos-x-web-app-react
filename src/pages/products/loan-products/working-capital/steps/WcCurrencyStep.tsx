/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useFormText } from './useFormText'
import { currencyErrors } from '../workingCapitalProductFormUtils'
import { ChoiceField, TextField } from './FormField'
import type { StepProps } from './WcDetailsStep'

const WcCurrencyStep = ({ form, update, template, showErrors }: StepProps) => {
  const errors = showErrors ? currencyErrors(form) : {}
  const label = useFormText('currency')
  const currencies = template.currencyOptions ?? []
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col md:flex-row gap-6">
        <ChoiceField
          label={label('currency')}
          required
          placeholder={label('currencyPlaceholder')}
          value={form.currencyCode}
          onChange={currencyCode => {
            // The currency's own decimal places, as Angular fills them in
            const decimals = currencies.find(
              c => c.code === currencyCode
            )?.decimalPlaces
            update({
              currencyCode,
              digitsAfterDecimal:
                decimals === undefined
                  ? form.digitsAfterDecimal
                  : String(decimals),
            })
          }}
          options={currencies.map(c => ({
            id: c.code,
            name: c.displayLabel ?? c.name,
          }))}
          error={errors.currencyCode}
        />
        <TextField
          label={label('digitsAfterDecimal')}
          required
          type="number"
          min="0"
          value={form.digitsAfterDecimal}
          onChange={digitsAfterDecimal => update({ digitsAfterDecimal })}
          error={errors.digitsAfterDecimal}
        />
      </div>
      <div className="md:w-[48%]">
        <TextField
          label={label('inMultiplesOf')}
          required
          type="number"
          min="0"
          value={form.inMultiplesOf}
          onChange={inMultiplesOf => update({ inMultiplesOf })}
          error={errors.inMultiplesOf}
        />
      </div>
    </div>
  )
}

export default WcCurrencyStep
