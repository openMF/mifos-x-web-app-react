/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import {
  allowsFloatingRateChoice,
  loanTerm,
  repaymentFrequencyOptions,
  type EnumOption,
  type FieldLabelKey,
  type LoanAccountStepProps,
  type LoanAccountTemplate,
} from '../loan-account-form'

type PreviewStepProps = LoanAccountStepProps & {
  template: LoanAccountTemplate
}

const LoanAccountPreviewStep = ({
  formData,
  productTemplate,
  template,
}: PreviewStepProps) => {
  const { t } = useTranslation('clients')
  const { t: tc } = useTranslation('common')
  const field = (name: FieldLabelKey) => t(`loanApplication.fields.${name}`)

  const optionName = (options: EnumOption[] | undefined, id?: number) =>
    options?.find(option => option.id === id)?.value
  const byId = <T extends { id: number }>(list: T[] | undefined, id?: number) =>
    list?.find(item => item.id === id)
  const frequency = optionName(
    repaymentFrequencyOptions(productTemplate),
    formData.repaymentFrequencyType
  )
  const withUnit = (value?: number, unit?: string) =>
    value === undefined ? undefined : `${value} ${unit ?? ''}`.trim()

  const sections: {
    title: string
    rows: [string, string | number | undefined][]
  }[] = [
    {
      title: t('loanApplication.steps.details'),
      rows: [
        [
          field('product'),
          byId(template.productOptions, formData.productId)?.name,
        ],
        [
          field('loanOfficer'),
          byId(productTemplate?.loanOfficerOptions, formData.loanOfficerId)
            ?.displayName,
        ],
        [
          field('loanPurpose'),
          byId(productTemplate?.loanPurposeOptions, formData.loanPurposeId)
            ?.name,
        ],
        [
          field('fund'),
          byId(productTemplate?.fundOptions, formData.fundId)?.name,
        ],
        [field('submittedOn'), formData.submittedOnDate],
        [field('expectedDisbursement'), formData.expectedDisbursementDate],
        [field('externalId'), formData.externalId.trim() || undefined],
      ],
    },
    {
      title: t('loanApplication.steps.terms'),
      rows: [
        [
          field('principal'),
          withUnit(formData.principal, productTemplate?.currency?.code),
        ],
        [field('numberOfRepayments'), formData.numberOfRepayments],
        [field('repaidEvery'), withUnit(formData.repaymentEvery, frequency)],
        [field('loanTerm'), withUnit(loanTerm(formData), frequency)],
        formData.isLoanProductLinkedToFloatingRate
          ? [
              field('interestRateDifferential'),
              withUnit(
                formData.interestRateDifferential,
                productTemplate?.interestRateFrequencyType?.value
              ),
            ]
          : [
              field('interestRate'),
              withUnit(
                formData.interestRatePerPeriod,
                productTemplate?.interestRateFrequencyType?.value
              ),
            ],
        [
          field('amortization'),
          optionName(
            productTemplate?.amortizationTypeOptions,
            formData.amortizationType
          ),
        ],
        [
          field('interestType'),
          optionName(
            productTemplate?.interestTypeOptions,
            formData.interestType
          ),
        ],
        [
          field('interestCalculationPeriod'),
          optionName(
            productTemplate?.interestCalculationPeriodTypeOptions,
            formData.interestCalculationPeriodType
          ),
        ],
        [
          field('repaymentStrategy'),
          productTemplate?.transactionProcessingStrategyOptions?.find(
            option => option.code === formData.transactionProcessingStrategyCode
          )?.name,
        ],
        ...(allowsFloatingRateChoice(productTemplate)
          ? [
              [
                field('isFloatingRate'),
                formData.isFloatingInterestRate
                  ? tc('actions.yes')
                  : tc('actions.no'),
              ] as [string, string],
            ]
          : []),
      ],
    },
    {
      title: t('loanApplication.steps.charges'),
      rows: formData.charges.map(charge => [
        charge.name ?? String(charge.chargeId),
        [charge.amount, charge.timeType?.value, charge.dueDate]
          .filter(part => part !== undefined && part !== '')
          .join(' | '),
      ]),
    },
  ]

  return (
    <div className="flex flex-col gap-8">
      {sections.map(section => (
        <div key={section.title}>
          <h3 className="text-lg font-semibold mb-3">{section.title}</h3>
          {section.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t('loanApplication.noCharges')}
            </p>
          ) : (
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-sm">
              {section.rows.map(([label, value], index) => (
                <div
                  key={`${label}-${index}`}
                  className="flex justify-between gap-4 border-b py-1"
                >
                  <dt className="font-medium">{label}</dt>
                  <dd className="text-right">{value ?? '-'}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      ))}
    </div>
  )
}

export default LoanAccountPreviewStep
