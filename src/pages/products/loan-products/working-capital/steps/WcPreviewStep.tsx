/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useFormText } from './useFormText'
import type { StepProps } from './WcDetailsStep'

const name = (
  options: { id: number | string; name: string }[] | undefined,
  id: string
) => options?.find(o => String(o.id) === id)?.name

const WcPreviewStep = ({ form, template }: StepProps) => {
  const label = useFormText('preview')
  const accountingText = useFormText('accounting')
  const value = (text?: string) => (text && text !== '' ? text : '-')
  const strategyName =
    template.paymentAmountCalculationStrategyOptions?.find(
      o => o.id === form.strategy
    )?.value ?? form.strategy
  const pricing =
    form.strategy === 'ANNUAL_EIR'
      ? [form.minAnnualEir, form.annualEir, form.maxAnnualEir]
      : form.strategy === 'PAYMENT_AMOUNT'
        ? [form.minPaymentAmount, form.paymentAmount, form.maxPaymentAmount]
        : [
            form.minPeriodPaymentRate,
            form.periodPaymentRate,
            form.maxPeriodPaymentRate,
          ]
  const rows: [string, string][] = [
    [label('name'), value(form.name)],
    [label('shortName'), value(form.shortName)],
    [label('fund'), value(name(template.fundOptions, form.fundId))],
    [label('currency'), value(form.currencyCode)],
    [
      label('principal'),
      [form.minPrincipal, form.principal, form.maxPrincipal]
        .map(value)
        .join(' / '),
    ],
    [label('strategy'), strategyName],
    [label('pricing'), pricing.map(value).join(' / ')],
    [label('discount'), value(form.discount)],
    [
      label('repayment'),
      `${value(form.repaymentEvery)} ${value(
        template.periodFrequencyTypeOptions?.find(
          o => o.id === form.repaymentFrequencyType
        )?.value
      )}`,
    ],
    [
      label('amortization'),
      value(
        template.amortizationTypeOptions?.find(
          o => o.id === form.amortizationType
        )?.value
      ),
    ],
    [
      label('delinquencyBucket'),
      value(name(template.delinquencyBucketOptions, form.delinquencyBucketId)),
    ],
    [label('breach'), value(name(template.breachOptions, form.breachId))],
    [
      label('allocation'),
      form.allocations.map(a => a.transactionType).join(', '),
    ],
    [label('accounting'), accountingText(`rules.${form.accountingRule}`)],
  ]
  return (
    <dl className="grid gap-x-8 gap-y-3 md:grid-cols-2">
      {rows.map(([term, description]) => (
        <div key={term} className="flex justify-between gap-4 border-b py-2">
          <dt className="text-muted-foreground">{term}</dt>
          <dd className="font-medium text-right">{description}</dd>
        </div>
      ))}
    </dl>
  )
}

export default WcPreviewStep
