/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'

import { formatDate } from '@/lib/date-utils'
import type {
  AccountRequest,
  GetAccountsTypeTemplateResponse,
  GetClientsSavingsAccounts,
} from '@/fineract-api'
import type { SharesAccountCharge } from './shares-account-charges'

interface SharesAccountPreviewStepProps {
  formData: AccountRequest
  charges: SharesAccountCharge[]
  template: GetAccountsTypeTemplateResponse
  savingsAccounts: GetClientsSavingsAccounts[]
}

const SharesAccountPreviewStep = ({
  formData,
  charges,
  template,
  savingsAccounts,
}: SharesAccountPreviewStepProps) => {
  const { t, i18n } = useTranslation('clients')
  const { t: tc } = useTranslation('common')

  const product = Array.from(template.productOptions ?? []).find(
    option => option.id === formData.productId
  )
  const savingsAccount = savingsAccounts.find(
    account => account.id === formData.savingsAccountId
  )
  // The default rounds to three decimals, which is not what is submitted
  const formatNumber = (value?: number) =>
    value?.toLocaleString(i18n.language, { maximumFractionDigits: 20 })
  const withPeriod = (value?: number, type?: string) =>
    value === undefined ? undefined : `${value} ${type ?? ''}`.trim()

  const sections: {
    title: string
    rows: { key: string; label: string; value?: string | number }[]
  }[] = [
    {
      title: t('sharesAccountApplication.steps.details'),
      rows: [
        {
          key: 'product',
          label: t('sharesAccountApplication.fields.product'),
          value: product?.name,
        },
        {
          key: 'submittedOn',
          label: t('sharesAccountApplication.fields.submittedOn'),
          value:
            formData.submittedDate &&
            formatDate(formData.submittedDate, i18n.language),
        },
        {
          key: 'externalId',
          label: t('sharesAccountApplication.fields.externalId'),
          value: formData.externalId,
        },
      ],
    },
    {
      title: t('sharesAccountApplication.steps.terms'),
      rows: [
        {
          key: 'currency',
          label: t('sharesAccountApplication.fields.currency'),
          value: formData.currencyCode,
        },
        {
          key: 'currentPrice',
          label: t('sharesAccountApplication.fields.currentPrice'),
          value: formatNumber(formData.unitPrice),
        },
        {
          key: 'totalShares',
          label: t('sharesAccountApplication.fields.totalShares'),
          value: formatNumber(formData.requestedShares),
        },
        {
          key: 'savingsAccount',
          label: t('sharesAccountApplication.fields.savingsAccount'),
          value:
            savingsAccount &&
            `${savingsAccount.accountNo} - ${savingsAccount.productName}`,
        },
        {
          key: 'applicationDate',
          label: t('sharesAccountApplication.fields.applicationDate'),
          value:
            formData.applicationDate &&
            formatDate(formData.applicationDate, i18n.language),
        },
        {
          key: 'allowDividends',
          label: t('sharesAccountApplication.fields.allowDividends'),
          value:
            formData.allowDividendCalculationForInactiveClients === 'true'
              ? tc('actions.yes')
              : tc('actions.no'),
        },
        {
          key: 'minimumActivePeriod',
          label: t('sharesAccountApplication.fields.minimumActivePeriod'),
          value: withPeriod(
            formData.minimumActivePeriod,
            formData.minimumActivePeriodFrequencyType
          ),
        },
        {
          key: 'lockinPeriod',
          label: t('sharesAccountApplication.fields.lockinPeriod'),
          value: withPeriod(
            formData.lockinPeriodFrequency,
            formData.lockinPeriodFrequencyType
          ),
        },
      ],
    },
    {
      title: t('sharesAccountApplication.steps.charges'),
      rows: charges.map(charge => ({
        key: String(charge.chargeId),
        label: charge.name ?? String(charge.chargeId),
        value: [
          formatNumber(charge.amount),
          charge.calculationType,
          charge.timeType,
        ]
          .filter(part => part !== undefined)
          .join(' · '),
      })),
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      {sections.map(({ title, rows }) => (
        <section key={title} aria-label={title} className="flex flex-col gap-2">
          <h3 className="font-semibold border-b pb-1">{title}</h3>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t('sharesAccountApplication.noCharges')}
            </p>
          ) : (
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-sm">
              {rows
                .filter(({ value }) => value !== undefined && value !== '')
                .map(({ key, label, value }) => (
                  <div key={key} className="flex gap-2">
                    <dt className="font-medium">{label}:</dt>
                    <dd className="text-muted-foreground">{value}</dd>
                  </div>
                ))}
            </dl>
          )}
        </section>
      ))}
    </div>
  )
}

export default SharesAccountPreviewStep
