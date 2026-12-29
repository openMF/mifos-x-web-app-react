/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import i18next from 'i18next'
import { Separator } from '@radix-ui/react-separator'

import { formatDate } from '@/lib/date-utils'
import type productsEn from '@/locales/en-US/products.json'
import {
  ADVANCED_MAPPINGS,
  glAccountLabel,
  readMappings,
} from '../loanProductAccounting'
import { useAllocationLabels } from '../shared-steps/payment-allocation/allocationLabels'
import {
  accountsShownFor,
  usesAccounting,
  type WorkingCapitalAccountSection,
} from './workingCapitalAccounting'
import type {
  StringEnumOption,
  WorkingCapitalBreach,
  WorkingCapitalNearBreach,
  WorkingCapitalProduct,
} from './workingCapitalProductsApi'

type WorkingCapitalText = (typeof productsEn)['workingCapitalProducts']

/** Groups of Fineract option codes translated under workingCapitalProducts.options */
type OptionGroup = keyof WorkingCapitalText['options']

/** Keys under workingCapitalProducts.view.fields */
type FieldKey = keyof WorkingCapitalText['view']['fields']

const OVERRIDES = [
  'breach',
  'delinquencyBucketClassification',
  'discountDefault',
  'periodPaymentFrequency',
  'periodPaymentFrequencyType',
] as const

const SECTIONS: WorkingCapitalAccountSection[] = [
  'assetsLiabilities',
  'assets',
  'income',
  'expenses',
  'liabilities',
]

/** Amounts with 2 decimals, counts with none, like the Angular formatNumber pipe */
const formatNumber = (value: number | undefined, decimals = 2) =>
  value === undefined || value === null
    ? '—'
    : new Intl.NumberFormat(i18next.resolvedLanguage ?? 'en', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(value)

/** Rates keep up to 6 decimals, like Angular's number: '1.0-6' */
const formatRate = (value: number | undefined) =>
  value === undefined || value === null
    ? '—'
    : new Intl.NumberFormat(i18next.resolvedLanguage ?? 'en', {
        maximumFractionDigits: 6,
      }).format(value)

const Section = ({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) => (
  <>
    <h2 className="text-md font-semibold text-blue-600 mt-5 mb-2 ml-4">
      {title}
    </h2>
    <div className="p-6 grid grid-cols-2 gap-y-4 text-sm">{children}</div>
    <Separator className="my-6 h-[1px] w-full bg-zinc-200 dark:bg-zinc-700" />
  </>
)

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <>
    <div className="font-medium text-zinc-500 dark:text-zinc-400">{label}:</div>
    <div>{children}</div>
  </>
)

/** A breach or near breach, one attribute per line, like Angular's breach-display */
const Attributes = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
    {rows.map(([label, value]) => (
      <div key={label} className="contents">
        <dt className="text-zinc-500 dark:text-zinc-400">{label}:</dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>
)

export const WorkingCapitalProductSummary = ({
  product,
}: {
  product: WorkingCapitalProduct
}) => {
  const { t } = useTranslation('products')
  const { t: tc } = useTranslation('common')
  const allocationLabels = useAllocationLabels({})

  const yesNo = (value: boolean | undefined) =>
    value ? tc('actions.yes') : tc('actions.no')

  // Translated by Fineract code; a code added later falls back to Fineract's text
  const optionLabels = t('workingCapitalProducts.options', {
    returnObjects: true,
  }) as Record<OptionGroup, Record<string, string | undefined>>
  const ruleLabels = t('workingCapitalProducts.view.accounting.rules', {
    returnObjects: true,
  }) as Record<string, string | undefined>

  const option = (group: OptionGroup, value?: StringEnumOption) => {
    if (!value) return '—'
    const code = value.code ?? value.id
    return optionLabels[group]?.[code] ?? value.value ?? code
  }

  const range = (
    value: number | undefined,
    min: number | undefined,
    max: number | undefined,
    format: (v: number | undefined) => string,
    key: 'range' | 'percentRange' = 'range'
  ) =>
    t(`workingCapitalProducts.view.${key}`, {
      value: format(value),
      // Angular shows the default value in place of a missing limit
      min: format(min || value),
      max: format(max || value),
    })

  const breachRows = (breach: WorkingCapitalBreach): [string, ReactNode][] => [
    [t('workingCapitalProducts.view.breachDetails.name'), breach.name],
    [
      t('workingCapitalProducts.view.breachDetails.frequency'),
      `${formatNumber(breach.breachFrequency, 0)} ${option('frequencyTypes', breach.breachFrequencyType)}`,
    ],
    [
      t('workingCapitalProducts.view.breachDetails.calculationType'),
      option('calculationTypes', breach.breachAmountCalculationType),
    ],
    [
      t('workingCapitalProducts.view.breachDetails.amount'),
      formatNumber(breach.breachAmount),
    ],
  ]

  const nearBreachRows = (
    nearBreach: WorkingCapitalNearBreach
  ): [string, ReactNode][] => [
    [
      t('workingCapitalProducts.view.breachDetails.nearBreachName'),
      nearBreach.name,
    ],
    [
      t('workingCapitalProducts.view.breachDetails.frequency'),
      `${formatNumber(nearBreach.frequency, 0)} ${option('frequencyTypes', nearBreach.frequencyType)}`,
    ],
    [
      t('workingCapitalProducts.view.breachDetails.threshold'),
      `${formatNumber(nearBreach.threshold)} %`,
    ],
  ]

  const strategy = product.paymentAmountCalculationStrategy?.code
  const overrides = product.allowAttributeOverrides ?? {}
  const allowOverrides = OVERRIDES.some(key => overrides[key])
  const accounts = accountsShownFor(product)
  const advancedMappings = ADVANCED_MAPPINGS.map(mapping => ({
    mapping,
    rows: readMappings(product as Record<string, unknown>, mapping),
  })).filter(({ rows }) => rows.length)
  const field = (key: FieldKey) =>
    t(`workingCapitalProducts.view.fields.${key}`)

  return (
    <div className="bg-white dark:bg-zinc-800 rounded-md border border-zinc-200 dark:border-zinc-700 shadow-sm">
      <Section title={t('workingCapitalProducts.view.sections.details')}>
        <Row label={field('shortName')}>{product.shortName ?? '—'}</Row>
        {product.externalId && (
          <Row label={field('externalId')}>{product.externalId}</Row>
        )}
        {product.fundId && (
          <Row label={field('fund')}>{product.fundName ?? '—'}</Row>
        )}
        {product.startDate && (
          <Row label={field('startDate')}>{formatDate(product.startDate)}</Row>
        )}
        {product.closeDate && (
          <Row label={field('closeDate')}>{formatDate(product.closeDate)}</Row>
        )}
        {product.description && (
          <Row label={field('description')}>{product.description}</Row>
        )}
      </Section>

      <Section title={t('workingCapitalProducts.view.sections.currency')}>
        <Row label={field('currency')}>{product.currency?.code ?? '—'}</Row>
        <Row label={field('decimalPlaces')}>
          {product.currency?.decimalPlaces ?? '—'}
        </Row>
        {!!product.currency?.inMultiplesOf && (
          <Row label={field('inMultiplesOf')}>
            {product.currency.inMultiplesOf}
          </Row>
        )}
      </Section>

      <Section title={t('workingCapitalProducts.view.sections.terms')}>
        <Row label={field('principal')}>
          {range(
            product.principal,
            product.minPrincipal,
            product.maxPrincipal,
            formatNumber
          )}
        </Row>
        <Row label={field('paymentAmountCalculationStrategy')}>
          {option('strategies', product.paymentAmountCalculationStrategy)}
        </Row>
        {strategy === 'ANNUAL_EIR' ? (
          <Row label={field('annualEir')}>
            {range(
              product.annualEir,
              product.minAnnualEir,
              product.maxAnnualEir,
              formatRate,
              'percentRange'
            )}
          </Row>
        ) : strategy === 'PAYMENT_AMOUNT' ? (
          <Row label={field('paymentAmount')}>
            {range(
              product.paymentAmount,
              product.minPaymentAmount,
              product.maxPaymentAmount,
              formatNumber
            )}
          </Row>
        ) : (
          <Row label={field('periodPaymentRate')}>
            {range(
              product.periodPaymentRate,
              product.minPeriodPaymentRate,
              product.maxPeriodPaymentRate,
              formatNumber
            )}
          </Row>
        )}
        <Row label={field('discount')}>{formatNumber(product.discount)}</Row>
        <Row label={field('breach')}>
          {product.breach ? (
            <Attributes rows={breachRows(product.breach)} />
          ) : (
            '—'
          )}
        </Row>
        <Row label={field('enableNearBreach')}>
          {yesNo(!!product.nearBreach)}
        </Row>
        {product.nearBreach && (
          <Row label={field('nearBreach')}>
            <Attributes rows={nearBreachRows(product.nearBreach)} />
          </Row>
        )}
        {product.breach && (
          <>
            <Row label={field('breachGraceDays')}>
              {formatNumber(product.breachGraceDays ?? 0, 0)}
            </Row>
            {product.breachStartType && (
              <Row label={field('breachStartType')}>
                {option('startTypes', product.breachStartType)}
              </Row>
            )}
          </>
        )}
        <Row label={field('repayEvery')}>
          {`${product.repaymentEvery ?? '—'} ${option('frequencyTypes', product.repaymentFrequencyType)}`}
        </Row>
      </Section>

      <Section title={t('workingCapitalProducts.view.sections.settings')}>
        {product.amortizationType?.value && (
          <Row label={field('amortization')}>
            {option('amortizationTypes', product.amortizationType)}
          </Row>
        )}
        <Row label={field('npvDayCount')}>
          {formatNumber(product.npvDayCount, 0)}
        </Row>
        <Row label={field('paymentAllocation')}>
          <div className="flex flex-col gap-2">
            {(product.paymentAllocation ?? []).map(allocation => (
              <details
                key={allocation.transactionType}
                className="rounded border border-zinc-200 dark:border-zinc-700 px-3 py-2"
              >
                <summary className="cursor-pointer font-medium">
                  {t('workingCapitalProducts.view.allocation.transactionType')}:{' '}
                  {allocationLabels.transactionType(allocation.transactionType)}
                </summary>
                <table className="mt-2 w-full text-left">
                  <thead>
                    <tr>
                      <th className="pr-4">
                        {t('workingCapitalProducts.view.allocation.order')}
                      </th>
                      <th>
                        {t('workingCapitalProducts.view.allocation.rule')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...allocation.paymentAllocationOrder]
                      .sort((a, b) => a.order - b.order)
                      .map(({ paymentAllocationRule, order }) => (
                        <tr key={paymentAllocationRule}>
                          <td className="pr-4">{order}</td>
                          <td>
                            {allocationLabels.paymentRule(
                              paymentAllocationRule
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </details>
            ))}
          </div>
        </Row>
      </Section>

      <Section title={t('workingCapitalProducts.view.sections.moratorium')}>
        <Row label={field('delinquencyBucket')}>
          {product.delinquencyBucket?.name || field('unassigned')}
        </Row>
        {product.delinquencyBucket && (
          <>
            <Row label={field('installmentLevelDelinquency')}>
              {yesNo(product.enableInstallmentLevelDelinquency)}
            </Row>
            {product.delinquencyGraceDays !== undefined &&
              product.delinquencyGraceDays !== null && (
                <Row label={field('delinquencyGraceDays')}>
                  {formatNumber(product.delinquencyGraceDays, 0)}
                </Row>
              )}
            {product.delinquencyStartType && (
              <Row label={field('delinquencyStartType')}>
                {option('startTypes', product.delinquencyStartType)}
              </Row>
            )}
          </>
        )}
        <Row label={field('allowAttributeOverrides')}>
          {yesNo(allowOverrides)}
        </Row>
        {allowOverrides &&
          OVERRIDES.map(key => (
            <Row
              key={key}
              label={t(`workingCapitalProducts.view.overrides.${key}`)}
            >
              {yesNo(overrides[key])}
            </Row>
          ))}
      </Section>

      <Section title={t('workingCapitalProducts.view.sections.accounting')}>
        <Row label={field('accountingType')}>
          {(product.accountingRule &&
            (ruleLabels[product.accountingRule.id] ??
              product.accountingRule.value)) ||
            '—'}
        </Row>
        {usesAccounting(product) &&
          SECTIONS.map(section => {
            const rows = accounts.filter(a => a.section === section)
            if (!rows.length) return null
            return (
              <div key={section} className="contents">
                <h3 className="col-span-2 pt-2 font-semibold text-blue-600">
                  {section === 'assetsLiabilities'
                    ? t(
                        'workingCapitalProducts.view.accounting.assetsLiabilities'
                      )
                    : t(`loanProductAccounting.sections.${section}`)}
                </h3>
                {rows.map(({ key, label, account }) => (
                  <Row
                    key={key}
                    label={t(`loanProductAccounting.fields.${label}`)}
                  >
                    {glAccountLabel(account) ||
                      t('loanProductAccounting.notMapped')}
                  </Row>
                ))}
              </div>
            )
          })}
        {usesAccounting(product) &&
          advancedMappings.map(({ mapping, rows }) => (
            <div key={mapping.key} className="contents">
              <h3 className="col-span-2 pt-2 font-semibold">
                {t(`loanProductAccounting.advanced.${mapping.label}.title`)}
              </h3>
              {rows.map(({ value, account }, i) => (
                <Row key={i} label={value?.name ?? '—'}>
                  {glAccountLabel(account) || '—'}
                </Row>
              ))}
            </div>
          ))}
      </Section>
    </div>
  )
}

export default WorkingCapitalProductSummary
