/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import type { AxiosError } from 'axios'

import FixedDepositProductDetailsStep from './create-fixed-deposit-product-stepper/FixedDepositProductDetailsStep'
import FixedDepositProductCurrencyStep from './create-fixed-deposit-product-stepper/FixedDepositProductCurrencyStep'
import FixedDepositProductTermsStep from './create-fixed-deposit-product-stepper/FixedDepositProductTermsStep'
import FixedDepositProductSettingsStep from './create-fixed-deposit-product-stepper/FixedDepositProductSettingsStep'
import FixedDepositProductInterestRateChartStep from './create-fixed-deposit-product-stepper/FixedDepositProductInterestRateChartStep'
import FixedDepositProductChargesStep from './create-fixed-deposit-product-stepper/FixedDepositProductChargesStep'
import FixedDepositProductAccountingStep from './create-fixed-deposit-product-stepper/FixedDepositProductAccountingStep'
import {
  ACCOUNT_MAPPING_FIELDS,
  ACCOUNTING_RULE_ACCRUAL_PERIODIC,
  ACCOUNTING_RULE_NONE,
  ACCRUAL_ONLY_FIELDS,
  type FieldLabelKey,
  type FixedDepositStepProps,
} from './fixed-deposit-product-form'

type FineractErrorResponse = {
  defaultUserMessage?: string
  errors?: { defaultUserMessage?: string }[]
}

/** The messages Fineract returns for a rejected request, or the fallback */
export const fineractErrorMessage = (error: unknown, fallback: string) => {
  const data = (error as AxiosError<FineractErrorResponse>).response?.data
  const messages = (data?.errors ?? [])
    .map(err => err.defaultUserMessage)
    .filter(Boolean)
  return messages.length > 0
    ? messages.join(' ')
    : data?.defaultUserMessage || fallback
}

const isMissing = (value: unknown) =>
  value === undefined || value === null || value === ''

/**
 * The steps of the fixed deposit product form, with their validation. Used by
 * the create and the edit page.
 */
export const useFixedDepositProductSteps = ({
  formData,
  onChange,
  template,
  savedDepositLimits,
}: FixedDepositStepProps & {
  /**
   * The deposit limits the product was saved with, on the edit page. Fineract
   * rejects null for them on update, so once set they can't be cleared
   */
  savedDepositLimits?: { min?: number; max?: number }
}) => {
  const { t } = useTranslation('products')

  const field = (name: FieldLabelKey) =>
    t(`createFixedDepositProduct.fields.${name}`)
  const required = (name: FieldLabelKey) =>
    t('createFixedDepositProduct.validation.required', { field: field(name) })

  /** Returns the first required field, keyed by its label, that is empty */
  const firstMissing = (fields: [unknown, FieldLabelKey][]) => {
    const missing = fields.find(([value]) => isMissing(value))
    return missing ? required(missing[1]) : null
  }

  /** Returns a message for the first field that is set but fails the check */
  const firstFailing = (
    fields: [number | undefined, FieldLabelKey][],
    fails: (value: number) => boolean,
    message: 'greaterThanZero' | 'wholeNumber'
  ) => {
    const failing = fields.find(
      ([value]) => value !== undefined && fails(value)
    )
    return failing
      ? t(`createFixedDepositProduct.validation.${message}`, {
          field: field(failing[1]),
        })
      : null
  }

  /** Fineract rejects a period whose frequency or type is sent alone */
  const firstIncompletePair = (
    pairs: [
      [number | undefined, FieldLabelKey],
      [number | undefined, FieldLabelKey],
    ][]
  ) => {
    for (const [[frequency, frequencyLabel], [type, typeLabel]] of pairs) {
      if (isMissing(frequency) === isMissing(type)) continue
      const [missingLabel, setLabel] = isMissing(frequency)
        ? [frequencyLabel, typeLabel]
        : [typeLabel, frequencyLabel]
      return t('createFixedDepositProduct.validation.pairRequired', {
        field: field(missingLabel),
        other: field(setLabel),
      })
    }
    return null
  }

  const validateDetails = () =>
    firstMissing([
      [formData.name.trim(), 'productName'],
      [formData.shortName.trim(), 'shortName'],
      [formData.description.trim(), 'description'],
    ])

  const validateCurrency = () => {
    const missing = firstMissing([
      [formData.currencyCode, 'currency'],
      [formData.digitsAfterDecimal, 'decimalPlaces'],
    ])
    if (missing) return missing
    const notWhole = firstFailing(
      [
        [formData.digitsAfterDecimal, 'decimalPlaces'],
        [formData.inMultiplesOf, 'inMultiplesOf'],
      ],
      value => !Number.isInteger(value),
      'wholeNumber'
    )
    if (notWhole) return notWhole
    const { digitsAfterDecimal = 0 } = formData
    if (digitsAfterDecimal < 0 || digitsAfterDecimal > 6) {
      return t('createFixedDepositProduct.validation.decimalPlacesRange', {
        field: field('decimalPlaces'),
      })
    }
    if (formData.inMultiplesOf !== undefined && formData.inMultiplesOf < 1) {
      return t('createFixedDepositProduct.validation.atLeastOne', {
        field: field('inMultiplesOf'),
      })
    }
    return null
  }

  const validateTerms = () => {
    const missing = firstMissing([
      [formData.depositAmount, 'depositAmount'],
      [formData.interestCompoundingPeriodType, 'interestCompoundingPeriod'],
      [formData.interestPostingPeriodType, 'interestPostingPeriod'],
      [formData.interestCalculationType, 'interestCalculatedUsing'],
      [formData.interestCalculationDaysInYearType, 'daysInYear'],
    ])
    if (missing) return missing
    const notPositive = firstFailing(
      [
        [formData.minDepositAmount, 'minDepositAmount'],
        [formData.depositAmount, 'depositAmount'],
        [formData.maxDepositAmount, 'maxDepositAmount'],
      ],
      value => value <= 0,
      'greaterThanZero'
    )
    if (notPositive) return notPositive
    const { minDepositAmount, depositAmount = 0, maxDepositAmount } = formData
    if (
      (savedDepositLimits?.min !== undefined &&
        minDepositAmount === undefined) ||
      (savedDepositLimits?.max !== undefined && maxDepositAmount === undefined)
    ) {
      return t('editFixedDepositProduct.depositLimitsCannotBeCleared')
    }
    if (minDepositAmount !== undefined && minDepositAmount > depositAmount) {
      return t('createFixedDepositProduct.validation.minAboveDefault')
    }
    if (maxDepositAmount !== undefined && depositAmount > maxDepositAmount) {
      return t('createFixedDepositProduct.validation.defaultAboveMax')
    }
    return null
  }

  const validateSettings = () => {
    const missing = firstMissing([
      [formData.minDepositTerm, 'minDepositTerm'],
      [formData.minDepositTermTypeId, 'minDepositTermType'],
      ...(formData.preClosurePenalApplicable
        ? ([
            [formData.preClosurePenalInterest, 'penalInterest'],
            [formData.preClosurePenalInterestOnTypeId, 'penalInterestOn'],
          ] as [unknown, FieldLabelKey][])
        : []),
      ...(formData.withHoldTax
        ? ([[formData.taxGroupId, 'taxGroup']] as [unknown, FieldLabelKey][])
        : []),
    ])
    if (missing) return missing
    const incomplete = firstIncompletePair([
      [
        [formData.lockinPeriodFrequency, 'lockinPeriodFrequency'],
        [formData.lockinPeriodFrequencyType, 'lockinPeriodType'],
      ],
      [
        [formData.inMultiplesOfDepositTerm, 'inMultiplesOfDepositTerm'],
        [
          formData.inMultiplesOfDepositTermTypeId,
          'inMultiplesOfDepositTermType',
        ],
      ],
      [
        [formData.maxDepositTerm, 'maxDepositTerm'],
        [formData.maxDepositTermTypeId, 'maxDepositTermType'],
      ],
    ])
    if (incomplete) return incomplete
    const terms: [number | undefined, FieldLabelKey][] = [
      [formData.minDepositTerm, 'minDepositTerm'],
      [formData.inMultiplesOfDepositTerm, 'inMultiplesOfDepositTerm'],
      [formData.maxDepositTerm, 'maxDepositTerm'],
    ]
    const termError =
      firstFailing(
        [[formData.lockinPeriodFrequency, 'lockinPeriodFrequency'], ...terms],
        value => !Number.isInteger(value),
        'wholeNumber'
      ) ?? firstFailing(terms, value => value <= 0, 'greaterThanZero')
    if (termError) return termError
    const { minDepositTerm, maxDepositTerm } = formData
    if (
      maxDepositTerm !== undefined &&
      minDepositTerm !== undefined &&
      formData.minDepositTermTypeId === formData.maxDepositTermTypeId &&
      minDepositTerm > maxDepositTerm
    ) {
      return t('createFixedDepositProduct.validation.minTermAboveMax')
    }
    return null
  }

  const validateChart = () => {
    const { chart } = formData
    // Fineract rejects a blank name for a chart it already has
    if (chart.id !== undefined && !chart.name.trim()) {
      return required('chartName')
    }
    if (!chart.fromDate) return required('fromDate')
    if (chart.endDate && chart.endDate < chart.fromDate) {
      return t('createFixedDepositProduct.validation.endBeforeFrom')
    }
    if (chart.chartSlabs.length === 0) {
      return t('createFixedDepositProduct.validation.slabRequired')
    }
    // A slab added before the grouping was switched may lack the fields the
    // new grouping needs
    if (chart.isPrimaryGroupingByAmount) {
      if (chart.chartSlabs.some(slab => isMissing(slab.amountRangeFrom))) {
        return required('amountRangeFrom')
      }
    } else if (
      chart.chartSlabs.some(
        slab => isMissing(slab.periodType) || isMissing(slab.fromPeriod)
      )
    ) {
      return required('periodFrom')
    }
    return null
  }

  const validateAccounting = () => {
    if (formData.accountingRule === ACCOUNTING_RULE_NONE) return null
    const isAccrual =
      formData.accountingRule === ACCOUNTING_RULE_ACCRUAL_PERIODIC
    const missing = Object.values(ACCOUNT_MAPPING_FIELDS)
      .flat()
      .filter(name => isAccrual || !ACCRUAL_ONLY_FIELDS.includes(name))
      .find(name => isMissing(formData.accounts[name]))
    return missing
      ? t('createFixedDepositProduct.validation.required', {
          field: t(`createFixedDepositProduct.accounts.${missing}`),
        })
      : null
  }

  const stepProps = { formData, onChange, template }
  const steps = [
    {
      title: t('createFixedDepositProduct.steps.details'),
      component: <FixedDepositProductDetailsStep {...stepProps} />,
      validate: validateDetails,
    },
    {
      title: t('createFixedDepositProduct.steps.currency'),
      component: <FixedDepositProductCurrencyStep {...stepProps} />,
      validate: validateCurrency,
    },
    {
      title: t('createFixedDepositProduct.steps.terms'),
      component: <FixedDepositProductTermsStep {...stepProps} />,
      validate: validateTerms,
    },
    {
      title: t('createFixedDepositProduct.steps.settings'),
      component: <FixedDepositProductSettingsStep {...stepProps} />,
      validate: validateSettings,
    },
    {
      title: t('createFixedDepositProduct.steps.interestRateChart'),
      component: <FixedDepositProductInterestRateChartStep {...stepProps} />,
      validate: validateChart,
    },
    {
      title: t('createFixedDepositProduct.steps.charges'),
      component: <FixedDepositProductChargesStep {...stepProps} />,
    },
    {
      title: t('createFixedDepositProduct.steps.accounting'),
      component: <FixedDepositProductAccountingStep {...stepProps} />,
      validate: validateAccounting,
    },
  ]

  /**
   * The stepper validates only the open step, and a user can reach Accounting
   * after clearing a field on an earlier step, so the form checks every step
   * again before the request is sent. Throws the first error, which the
   * stepper shows above the buttons.
   */
  const validateAllSteps = () => {
    for (const step of steps) {
      const error = step.validate?.()
      if (error) {
        throw new Error(
          t('createFixedDepositProduct.validation.stepInvalid', {
            step: step.title,
            error,
          })
        )
      }
    }
  }

  return { steps, validateAllSteps }
}
