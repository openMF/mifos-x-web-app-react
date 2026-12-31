/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import AppSelect from '@/components/custom/select/AppSelect'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import NumberField from './NumberField'
import {
  toSelectOptions,
  type EnumOption,
  type SavingsAccountStepProps,
} from '../savings-account-form'

type NumberKey =
  | 'nominalAnnualInterestRate'
  | 'minRequiredOpeningBalance'
  | 'lockinPeriodFrequency'
  | 'overdraftLimit'
  | 'nominalAnnualInterestRateOverdraft'
  | 'minOverdraftForInterestCalculation'
  | 'minRequiredBalance'
type SelectKey =
  | 'interestCompoundingPeriodType'
  | 'interestPostingPeriodType'
  | 'interestCalculationType'
  | 'interestCalculationDaysInYearType'
  | 'lockinPeriodFrequencyType'
type CheckboxKey =
  | 'withdrawalFeeForTransfers'
  | 'allowOverdraft'
  | 'enforceMinRequiredBalance'

const row = 'flex flex-col md:flex-row gap-6'

const SavingsAccountTermsStep = ({
  formData,
  onChange,
  productTemplate,
}: SavingsAccountStepProps) => {
  const { t } = useTranslation('savings')

  if (!productTemplate) {
    return (
      <p className="text-sm text-muted-foreground">
        {t('application.pickProduct')}
      </p>
    )
  }

  const { currency } = productTemplate

  const renderReadOnly = (label: string, value?: string | number) => (
    <div className="flex-1 space-y-1">
      <p className="text-sm font-medium">{label}</p>
      <p className="text-sm text-muted-foreground">{value ?? '—'}</p>
    </div>
  )

  const renderNumber = (field: NumberKey, required = false) => (
    <NumberField
      id={`savings-${field}`}
      label={`${t(`application.fields.${field}`)}${required ? '*' : ''}`}
      value={formData[field]}
      onChange={value => onChange({ ...formData, [field]: value })}
    />
  )

  const renderSelect = (
    field: SelectKey,
    options: EnumOption[] | undefined,
    required = true
  ) => (
    <AppSelect
      selectLabel={`${t(`application.fields.${field}`)}${required ? '*' : ''}`}
      selectPlaceholder={t('application.select')}
      selectValue={formData[field]?.toString() ?? ''}
      selectOnChange={value =>
        onChange({ ...formData, [field]: Number(value) })
      }
      selectOptions={toSelectOptions(options)}
      selectClassname="flex-1 space-y-2"
    />
  )

  const renderCheckbox = (field: CheckboxKey) => (
    <div className="flex items-center gap-3">
      <Checkbox
        id={`savings-${field}`}
        checked={formData[field]}
        onCheckedChange={checked =>
          onChange({ ...formData, [field]: !!checked })
        }
      />
      <Label
        htmlFor={`savings-${field}`}
        className="cursor-pointer font-normal"
      >
        {t(`application.fields.${field}`)}
      </Label>
    </div>
  )

  return (
    <div className="flex flex-col gap-6">
      <div className={row}>
        {renderReadOnly(t('application.fields.currency'), currency?.code)}
        {renderReadOnly(
          t('application.fields.decimalPlaces'),
          currency?.decimalPlaces
        )}
      </div>

      <div className={row}>
        {renderNumber('nominalAnnualInterestRate', true)}
        {renderSelect(
          'interestCompoundingPeriodType',
          productTemplate.interestCompoundingPeriodTypeOptions
        )}
      </div>

      <div className={row}>
        {renderSelect(
          'interestPostingPeriodType',
          productTemplate.interestPostingPeriodTypeOptions
        )}
        {renderSelect(
          'interestCalculationType',
          productTemplate.interestCalculationTypeOptions
        )}
      </div>

      <div className={row}>
        {renderSelect(
          'interestCalculationDaysInYearType',
          productTemplate.interestCalculationDaysInYearTypeOptions
        )}
        {renderNumber('minRequiredOpeningBalance')}
      </div>

      {renderCheckbox('withdrawalFeeForTransfers')}

      <Separator />

      <h3 className="font-semibold">
        {t('application.headings.lockinPeriod')}
      </h3>
      <div className={row}>
        {renderNumber('lockinPeriodFrequency')}
        {renderSelect(
          'lockinPeriodFrequencyType',
          productTemplate.lockinPeriodFrequencyTypeOptions,
          false
        )}
      </div>

      <Separator />

      <h3 className="font-semibold">{t('application.headings.overdraft')}</h3>
      {renderCheckbox('allowOverdraft')}
      {formData.allowOverdraft && (
        <div className={`${row} md:items-end`}>
          {renderNumber('minOverdraftForInterestCalculation')}
          {renderNumber('nominalAnnualInterestRateOverdraft')}
          {renderNumber('overdraftLimit')}
        </div>
      )}

      <Separator />

      {renderCheckbox('enforceMinRequiredBalance')}
      <div className={row}>
        {renderNumber('minRequiredBalance')}
        {/* Fineract takes this one from the product and refuses it here */}
        {productTemplate.minBalanceForInterestCalculation
          ? renderReadOnly(
              t('application.fields.minBalanceForInterestCalculation'),
              productTemplate.minBalanceForInterestCalculation
            )
          : null}
      </div>
    </div>
  )
}

export default SavingsAccountTermsStep
