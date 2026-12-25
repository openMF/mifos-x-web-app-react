/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import { formatDate } from '@/lib/date-utils'
import {
  chargeNeedsDate,
  chargeNeedsInterval,
  chargeUsesMonthDay,
  type AccountCharge,
  type EnumOption,
  type FieldLabelKey,
  type SavingsAccountStepProps,
  type SavingsAccountTemplate,
} from '../savings-account-form'

type PreviewStepProps = Omit<SavingsAccountStepProps, 'onChange'> & {
  template: SavingsAccountTemplate
}

type Row = [label: string, value: string | number | undefined]

const SavingsAccountPreviewStep = ({
  formData,
  template,
  productTemplate,
}: PreviewStepProps) => {
  const { t, i18n } = useTranslation('savings')
  const { t: tc } = useTranslation('common')

  const field = (name: FieldLabelKey) => t(`application.fields.${name}`)
  const optionName = (options: EnumOption[] | undefined, id?: number) =>
    options?.find(option => option.id === id)?.value
  const yesNo = (value: boolean) =>
    value ? tc('actions.yes') : tc('actions.no')

  /** Only the day and month of a yearly date are sent, so its year is left out */
  const chargeDate = (charge: AccountCharge) => {
    if (!charge.date || !chargeNeedsDate(charge)) return undefined
    if (!chargeUsesMonthDay(charge)) {
      return formatDate(charge.date, i18n.language)
    }
    const [year, month, day] = charge.date.split('-').map(Number)
    return new Date(year, month - 1, day).toLocaleDateString(i18n.language, {
      month: 'long',
      day: 'numeric',
    })
  }

  const chargeInterval = (charge: AccountCharge) => {
    if (!charge.feeInterval || !chargeNeedsInterval(charge)) return undefined
    const count = charge.feeInterval
    return chargeUsesMonthDay(charge)
      ? t('application.everyMonths', { count })
      : t('application.everyWeeks', { count })
  }

  const sections: { title: string; rows: Row[] }[] = [
    {
      title: t('application.steps.details'),
      rows: [
        [
          field('product'),
          template.productOptions?.find(p => p.id === formData.productId)?.name,
        ],
        [
          field('submittedOn'),
          formatDate(formData.submittedOnDate, i18n.language),
        ],
        [
          field('fieldOfficer'),
          productTemplate?.fieldOfficerOptions?.find(
            officer => officer.id === formData.fieldOfficerId
          )?.displayName,
        ],
        [field('externalId'), formData.externalId.trim()],
      ],
    },
    {
      title: t('application.steps.terms'),
      rows: productTemplate
        ? [
            [field('currency'), productTemplate.currency?.code],
            [field('decimalPlaces'), productTemplate.currency?.decimalPlaces],
            [
              field('nominalAnnualInterestRate'),
              formData.nominalAnnualInterestRate,
            ],
            [
              field('interestCompoundingPeriodType'),
              optionName(
                productTemplate.interestCompoundingPeriodTypeOptions,
                formData.interestCompoundingPeriodType
              ),
            ],
            [
              field('interestPostingPeriodType'),
              optionName(
                productTemplate.interestPostingPeriodTypeOptions,
                formData.interestPostingPeriodType
              ),
            ],
            [
              field('interestCalculationType'),
              optionName(
                productTemplate.interestCalculationTypeOptions,
                formData.interestCalculationType
              ),
            ],
            [
              field('interestCalculationDaysInYearType'),
              optionName(
                productTemplate.interestCalculationDaysInYearTypeOptions,
                formData.interestCalculationDaysInYearType
              ),
            ],
            [
              field('minRequiredOpeningBalance'),
              formData.minRequiredOpeningBalance,
            ],
            [
              field('withdrawalFeeForTransfers'),
              yesNo(formData.withdrawalFeeForTransfers),
            ],
            [
              t('application.headings.lockinPeriod'),
              formData.lockinPeriodFrequency === undefined
                ? undefined
                : `${formData.lockinPeriodFrequency} ${
                    optionName(
                      productTemplate.lockinPeriodFrequencyTypeOptions,
                      formData.lockinPeriodFrequencyType
                    ) ?? ''
                  }`.trim(),
            ],
            [field('allowOverdraft'), yesNo(formData.allowOverdraft)],
            ...(formData.allowOverdraft
              ? ([
                  [
                    field('minOverdraftForInterestCalculation'),
                    formData.minOverdraftForInterestCalculation,
                  ],
                  [
                    field('nominalAnnualInterestRateOverdraft'),
                    formData.nominalAnnualInterestRateOverdraft,
                  ],
                  [field('overdraftLimit'), formData.overdraftLimit],
                ] satisfies Row[])
              : []),
            [
              field('enforceMinRequiredBalance'),
              yesNo(formData.enforceMinRequiredBalance),
            ],
            [field('minRequiredBalance'), formData.minRequiredBalance],
          ]
        : [],
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      {sections.map(section => (
        <div key={section.title} className="flex flex-col gap-2">
          <h3 className="font-semibold border-b pb-1">{section.title}</h3>
          <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-sm">
            {section.rows
              .filter(([, value]) => value !== undefined && value !== '')
              .map(([label, value]) => (
                <div key={label} className="flex gap-2">
                  <dt className="font-medium">{label}:</dt>
                  <dd className="text-muted-foreground">{value}</dd>
                </div>
              ))}
          </dl>
        </div>
      ))}

      <div className="flex flex-col gap-2">
        <h3 className="font-semibold border-b pb-1">
          {t('application.steps.charges')}
        </h3>
        {formData.charges.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('application.noCharges')}
          </p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {formData.charges.map(charge => (
              <li key={charge.chargeId}>
                <span className="font-medium">{charge.name}:</span>{' '}
                <span className="text-muted-foreground">
                  {[
                    charge.amount,
                    charge.calculationType,
                    charge.timeType?.value,
                    chargeDate(charge),
                    chargeInterval(charge),
                  ]
                    .filter(part => part !== undefined)
                    .join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export default SavingsAccountPreviewStep
