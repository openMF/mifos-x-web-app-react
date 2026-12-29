/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import type { StringEnumOption } from '../loan-products/working-capital/workingCapitalProductsApi'

/** How the breach pages show Fineract's types and numbers, in the user's language */
export const useBreachText = () => {
  const { t, i18n } = useTranslation('products')

  // The working capital product pages already name these by Fineract code; a
  // code added later falls back to Fineract's text
  const labels = t('workingCapitalProducts.options', {
    returnObjects: true,
  }) as Record<
    'frequencyTypes' | 'calculationTypes',
    Record<string, string | undefined>
  >
  const option = (
    group: 'frequencyTypes' | 'calculationTypes',
    value?: StringEnumOption
  ) => (value ? (labels[group][value.code] ?? value.value) : '—')

  const number = (value: number | string | undefined, minDecimals = 0) =>
    value === undefined || value === null
      ? '—'
      : new Intl.NumberFormat(i18n.resolvedLanguage ?? 'en', {
          minimumFractionDigits: minDecimals,
          maximumFractionDigits: 6,
          // Decimal text is formatted exactly; the ES2020 types only know numbers
        }).format(value as number)

  return {
    frequencyType: (value?: StringEnumOption) =>
      option('frequencyTypes', value),
    calculationType: (value?: StringEnumOption) =>
      option('calculationTypes', value),
    count: (value?: number) => number(value),
    /** At least 2 decimals, and all of the up to 6 that Fineract stores */
    amount: (value?: string) => number(value, 2),
  }
}
