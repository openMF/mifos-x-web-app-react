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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  allowsFloatingRateChoice,
  loanTerm,
  repaymentFrequencyOptions,
  toOptionalNumber,
  toSelectOptions,
  type FieldLabelKey,
  type LoanAccountStepProps,
} from '../loan-account-form'

type NumberKey =
  | 'principal'
  | 'numberOfRepayments'
  | 'repaymentEvery'
  | 'interestRatePerPeriod'
  | 'interestRateDifferential'

type SelectKey =
  | 'repaymentFrequencyType'
  | 'amortizationType'
  | 'interestType'
  | 'interestCalculationPeriodType'

const LoanAccountTermsStep = ({
  formData,
  onChange,
  productTemplate,
}: LoanAccountStepProps) => {
  const { t } = useTranslation('clients')
  const field = (name: FieldLabelKey) => t(`loanApplication.fields.${name}`)
  const product = productTemplate?.product
  const frequencyName = repaymentFrequencyOptions(productTemplate).find(
    option => option.id === formData.repaymentFrequencyType
  )?.value
  const term = loanTerm(formData)

  const limits = (min?: number, max?: number) =>
    min !== undefined && max !== undefined
      ? t('loanApplication.fromProductLimits', { min, max })
      : ''

  /** A labelled number input that keeps an empty value unset */
  const numberField = (key: NumberKey, label: FieldLabelKey, hint = '') => (
    <div className="w-full md:w-[48%] space-y-2">
      <Label htmlFor={`loan-${key}`}>{field(label)}*</Label>
      <Input
        id={`loan-${key}`}
        type="number"
        min={0}
        value={formData[key] ?? ''}
        onChange={e =>
          onChange({ ...formData, [key]: toOptionalNumber(e.target.value) })
        }
      />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )

  const selectField = (
    key: SelectKey,
    label: FieldLabelKey,
    options: Array<{ id: string; name: string }>
  ) => (
    <AppSelect
      selectLabel={`${field(label)}*`}
      selectValue={formData[key]?.toString() ?? ''}
      selectOnChange={value => onChange({ ...formData, [key]: Number(value) })}
      selectPlaceholder={t('loanApplication.select')}
      selectOptions={options}
    />
  )

  const join = (...parts: Array<string | undefined>) =>
    parts.filter(Boolean).join(' | ')

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-6">
        {numberField(
          'principal',
          'principal',
          join(
            productTemplate?.currency?.code,
            limits(product?.minPrincipal, product?.maxPrincipal)
          )
        )}
        {numberField(
          'numberOfRepayments',
          'numberOfRepayments',
          limits(product?.minNumberOfRepayments, product?.maxNumberOfRepayments)
        )}
      </div>

      <div className="flex flex-wrap gap-6">
        {numberField('repaymentEvery', 'repaidEvery')}
        {selectField(
          'repaymentFrequencyType',
          'frequency',
          toSelectOptions(repaymentFrequencyOptions(productTemplate))
        )}
        {/* worked out from the repayments, like the Angular web app */}
        <div className="w-full md:w-[48%] space-y-2">
          <Label>{field('loanTerm')}</Label>
          <p className="text-sm py-2">
            {term !== undefined ? `${term} ${frequencyName ?? ''}`.trim() : '-'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-6">
        {formData.isLoanProductLinkedToFloatingRate
          ? numberField(
              'interestRateDifferential',
              'interestRateDifferential',
              productTemplate?.interestRateFrequencyType?.value ?? ''
            )
          : numberField(
              'interestRatePerPeriod',
              'interestRate',
              join(
                productTemplate?.interestRateFrequencyType?.value,
                limits(
                  product?.minInterestRatePerPeriod,
                  product?.maxInterestRatePerPeriod
                )
              )
            )}
        {selectField(
          'amortizationType',
          'amortization',
          toSelectOptions(productTemplate?.amortizationTypeOptions)
        )}
        {selectField(
          'interestType',
          'interestType',
          toSelectOptions(productTemplate?.interestTypeOptions)
        )}
        {selectField(
          'interestCalculationPeriodType',
          'interestCalculationPeriod',
          toSelectOptions(productTemplate?.interestCalculationPeriodTypeOptions)
        )}
      </div>

      {allowsFloatingRateChoice(productTemplate) && (
        <div className="flex items-center gap-2">
          <Checkbox
            id="loan-is-floating-rate"
            checked={formData.isFloatingInterestRate === true}
            onCheckedChange={value =>
              onChange({ ...formData, isFloatingInterestRate: Boolean(value) })
            }
          />
          <Label htmlFor="loan-is-floating-rate">
            {field('isFloatingRate')}
          </Label>
        </div>
      )}

      <AppSelect
        selectLabel={`${field('repaymentStrategy')}*`}
        selectValue={formData.transactionProcessingStrategyCode}
        selectOnChange={value =>
          onChange({ ...formData, transactionProcessingStrategyCode: value })
        }
        selectPlaceholder={t('loanApplication.select')}
        selectOptions={(
          productTemplate?.transactionProcessingStrategyOptions ?? []
        ).map(option => ({ id: option.code, name: option.name }))}
      />
    </div>
  )
}

export default LoanAccountTermsStep
