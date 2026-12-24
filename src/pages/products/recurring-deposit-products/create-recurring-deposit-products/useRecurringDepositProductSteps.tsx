/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import type { AxiosError } from 'axios'

import RecurringDepositProductDetailsStep from './create-recurring-deposit-products-stepper/RecurringDepositProductDetailsStep'
import RecurringDepositProductCurrencyStep from './create-recurring-deposit-products-stepper/RecurringDepositProductCurrencyStep'
import RecurringDepositProductTermsStep from './create-recurring-deposit-products-stepper/RecurringDepositProductTermsStep'
import RecurringDepositProductSettingsStep from './create-recurring-deposit-products-stepper/RecurringDepositProductSettingsStep'
import RecurringDepositProductInterestRateChartStep from './create-recurring-deposit-products-stepper/RecurringDepositProductInterestRateChartStep'
import RecurringDepositProductChargesStep from './create-recurring-deposit-products-stepper/RecurringDepositProductChargesStep'
import RecurringDepositProductAccountingStep from './create-recurring-deposit-products-stepper/RecurringDepositProductAccountingStep'
import {
  depositTermInDays,
  getRequiredGlMappings,
  getSlabRangeError,
  type FormUpdater,
  type RecurringDepositProductForm,
  type RecurringDepositProductTemplate,
} from './recurring-deposit-product-form'

type FineractError = {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

/** The messages Fineract returns for a rejected request, if any */
export const getApiErrorMessage = (err: unknown) => {
  const data = (err as AxiosError<FineractError>).response?.data
  const messages = (data?.errors ?? [])
    .map(error => error.defaultUserMessage)
    .filter(Boolean)
  return messages.length > 0 ? messages.join(' ') : data?.defaultUserMessage
}

const isBlank = (value?: string) => !value || value.trim() === ''

// Labels of the number fields checked for whole numbers and negative values
type NumberFieldLabel =
  | 'currency.decimalPlaces'
  | 'currency.inMultiplesOf'
  | 'settings.lockinPeriod'
  | 'settings.minDepositTerm'
  | 'settings.inMultiplesOfTerm'
  | 'settings.maxDepositTerm'
  | 'settings.penalInterest'
  | 'settings.minBalance'
  | 'chart.fromPeriod'
  | 'chart.toPeriod'
  | 'chart.amountRangeFrom'
  | 'chart.annualInterestRate'

type NumberFieldCheck = [number | undefined, NumberFieldLabel]

/**
 * The steps of the recurring deposit product form, with their validation.
 * Used by the create and the edit page.
 */
export const useRecurringDepositProductSteps = ({
  form,
  update,
  template,
  savedDepositLimits,
}: {
  form: RecurringDepositProductForm
  update: FormUpdater
  template?: RecurringDepositProductTemplate
  /**
   * The edited product's stored deposit limits. Fineract can't clear them
   * (it rejects null and keeps a limit the request leaves out), so a stored
   * limit must not be emptied
   */
  savedDepositLimits?: { min?: number; max?: number }
}) => {
  const { t } = useTranslation(['products', 'common'])

  // A field's label without the required marker, for use in a message
  const fieldName = (labelKey: NumberFieldLabel) =>
    t(`createRecurringDepositProduct.${labelKey}`).replace(/\*$/, '')

  // Each check takes [value, label key] pairs and skips values not entered
  const firstFailing = (
    fields: NumberFieldCheck[],
    fails: (value: number) => boolean,
    messageKey: 'wholeNumber' | 'notNegative'
  ) => {
    const failing = fields.find(
      ([value]) => value !== undefined && fails(value)
    )
    return failing
      ? t(`createRecurringDepositProduct.validation.${messageKey}`, {
          field: fieldName(failing[1]),
        })
      : null
  }
  const firstNotWhole = (fields: NumberFieldCheck[]) =>
    firstFailing(fields, value => !Number.isInteger(value), 'wholeNumber')
  const firstNegative = (fields: NumberFieldCheck[]) =>
    firstFailing(fields, value => value < 0, 'notNegative')

  const validateDetails = () => {
    if (isBlank(form.name))
      return t('createRecurringDepositProduct.validation.nameRequired')
    if (isBlank(form.shortName))
      return t('createRecurringDepositProduct.validation.shortNameRequired')
    if (isBlank(form.description))
      return t('createRecurringDepositProduct.validation.descriptionRequired')
    return null
  }

  const validateCurrency = () => {
    if (!form.currencyCode)
      return t('createRecurringDepositProduct.validation.currencyRequired')
    if (form.digitsAfterDecimal === undefined || form.digitsAfterDecimal < 0)
      return t('createRecurringDepositProduct.validation.decimalPlacesRequired')
    const notWhole = firstNotWhole([
      [form.digitsAfterDecimal, 'currency.decimalPlaces'],
      [form.inMultiplesOf, 'currency.inMultiplesOf'],
    ])
    if (notWhole) return notWhole
    if (form.digitsAfterDecimal > 6)
      return t('createRecurringDepositProduct.validation.decimalPlacesRange')
    if (form.inMultiplesOf !== undefined && form.inMultiplesOf <= 0)
      return t('createRecurringDepositProduct.validation.inMultiplesOfRequired')
    return null
  }

  const validateTerms = () => {
    const { minDepositAmount, depositAmount, maxDepositAmount } = form
    if (depositAmount === undefined || depositAmount <= 0)
      return t('createRecurringDepositProduct.validation.depositAmountRequired')
    if (
      (savedDepositLimits?.min !== undefined &&
        minDepositAmount === undefined) ||
      (savedDepositLimits?.max !== undefined && maxDepositAmount === undefined)
    )
      return t('editRecurringDepositProduct.depositLimitsCannotBeCleared')
    if (
      (minDepositAmount !== undefined && minDepositAmount <= 0) ||
      (maxDepositAmount !== undefined && maxDepositAmount <= 0)
    )
      return t('createRecurringDepositProduct.validation.depositLimitsPositive')
    if (
      (minDepositAmount !== undefined && minDepositAmount > depositAmount) ||
      (maxDepositAmount !== undefined && maxDepositAmount < depositAmount)
    )
      return t('createRecurringDepositProduct.validation.depositAmountRange')
    if (
      form.interestCompoundingPeriodType === undefined ||
      form.interestPostingPeriodType === undefined ||
      form.interestCalculationType === undefined ||
      form.interestCalculationDaysInYearType === undefined
    )
      return t('createRecurringDepositProduct.validation.interestRequired')
    return null
  }

  const validateSettings = () => {
    if (form.minDepositTerm === undefined || form.minDepositTerm <= 0)
      return t(
        'createRecurringDepositProduct.validation.minDepositTermRequired'
      )
    // The type dropdowns cannot be cleared, so a type picked without a value
    // is allowed and left out of the request
    const periodPairs = [
      [form.lockinPeriodFrequency, form.lockinPeriodFrequencyType],
      [form.minDepositTerm, form.minDepositTermTypeId],
      [form.inMultiplesOfDepositTerm, form.inMultiplesOfDepositTermTypeId],
      [form.maxDepositTerm, form.maxDepositTermTypeId],
    ]
    if (
      periodPairs.some(
        ([value, type]) => value !== undefined && type === undefined
      )
    )
      return t('createRecurringDepositProduct.validation.periodIncomplete')
    const notWhole = firstNotWhole([
      [form.lockinPeriodFrequency, 'settings.lockinPeriod'],
      [form.minDepositTerm, 'settings.minDepositTerm'],
      [form.inMultiplesOfDepositTerm, 'settings.inMultiplesOfTerm'],
      [form.maxDepositTerm, 'settings.maxDepositTerm'],
    ])
    if (notWhole) return notWhole
    const negative = firstNegative([
      [form.lockinPeriodFrequency, 'settings.lockinPeriod'],
      [
        form.preClosurePenalApplicable
          ? form.preClosurePenalInterest
          : undefined,
        'settings.penalInterest',
      ],
      [form.minBalanceForInterestCalculation, 'settings.minBalance'],
    ])
    if (negative) return negative
    if (
      (form.inMultiplesOfDepositTerm !== undefined &&
        form.inMultiplesOfDepositTerm <= 0) ||
      (form.maxDepositTerm !== undefined && form.maxDepositTerm <= 0)
    )
      return t('createRecurringDepositProduct.validation.depositTermsPositive')
    if (
      form.maxDepositTerm !== undefined &&
      form.minDepositTermTypeId !== undefined &&
      form.maxDepositTermTypeId !== undefined &&
      depositTermInDays(form.minDepositTerm, form.minDepositTermTypeId) >
        depositTermInDays(form.maxDepositTerm, form.maxDepositTermTypeId)
    )
      return t('createRecurringDepositProduct.validation.depositTermRange')
    if (
      form.preClosurePenalApplicable &&
      (form.preClosurePenalInterest === undefined ||
        form.preClosurePenalInterestOnTypeId === undefined)
    )
      return t('createRecurringDepositProduct.validation.penalRequired')
    if (form.withHoldTax && form.taxGroupId === undefined)
      return t('createRecurringDepositProduct.validation.taxGroupRequired')
    return null
  }

  const validateChart = () => {
    const { chart } = form
    // Fineract rejects a blank name for a chart it already has
    if (chart.id !== undefined && !chart.name.trim())
      return t('createRecurringDepositProduct.validation.chartNameRequired')
    if (!chart.fromDate)
      return t('createRecurringDepositProduct.validation.fromDateRequired')
    if (chart.endDate && chart.endDate < chart.fromDate)
      return t('createRecurringDepositProduct.validation.endDateBeforeFromDate')
    if (chart.chartSlabs.length === 0)
      return t('createRecurringDepositProduct.validation.slabRequired')
    for (const slab of chart.chartSlabs) {
      // A chart grouped by amount needs an amount range on each slab instead
      // of a period, so the period fields are optional there
      if (chart.isPrimaryGroupingByAmount) {
        if (
          slab.amountRangeFrom === undefined ||
          slab.annualInterestRate === undefined
        )
          return t(
            'createRecurringDepositProduct.validation.slabAmountFieldsRequired'
          )
        // A period type without a from period is left out of the request
        if (slab.fromPeriod !== undefined && slab.periodType === undefined)
          return t(
            'createRecurringDepositProduct.validation.slabPeriodIncomplete'
          )
      } else if (
        slab.periodType === undefined ||
        slab.fromPeriod === undefined ||
        slab.annualInterestRate === undefined
      )
        return t('createRecurringDepositProduct.validation.slabFieldsRequired')
      const notWhole = firstNotWhole([
        [slab.fromPeriod, 'chart.fromPeriod'],
        [slab.toPeriod, 'chart.toPeriod'],
      ])
      if (notWhole) return notWhole
      const negative = firstNegative([
        [slab.fromPeriod, 'chart.fromPeriod'],
        [slab.amountRangeFrom, 'chart.amountRangeFrom'],
        [slab.annualInterestRate, 'chart.annualInterestRate'],
      ])
      if (negative) return negative
      if (slab.amountRangeTo !== undefined && slab.amountRangeTo <= 0)
        return t(
          'createRecurringDepositProduct.validation.slabAmountRangeToPositive'
        )
      if (slab.toPeriod !== undefined && slab.toPeriod <= 0)
        return t(
          'createRecurringDepositProduct.validation.slabToPeriodPositive'
        )
      if (
        slab.toPeriod !== undefined &&
        slab.fromPeriod !== undefined &&
        slab.toPeriod < slab.fromPeriod
      )
        return t('createRecurringDepositProduct.validation.slabPeriodRange')
      if (
        slab.amountRangeFrom !== undefined &&
        slab.amountRangeTo !== undefined &&
        slab.amountRangeTo < slab.amountRangeFrom
      )
        return t('createRecurringDepositProduct.validation.slabAmountRange')
    }
    // Otherwise Fineract only reports these after Submit
    const rangeError = getSlabRangeError(
      chart.chartSlabs,
      chart.isPrimaryGroupingByAmount
    )
    if (rangeError === 'gap')
      return t('createRecurringDepositProduct.validation.slabRangeGap')
    if (rangeError === 'overlap')
      return t('createRecurringDepositProduct.validation.slabRangeOverlap')
    if (rangeError === 'periodTypeMismatch')
      return t(
        'createRecurringDepositProduct.validation.slabPeriodTypeMismatch'
      )
    if (rangeError === 'start')
      return t(
        chart.isPrimaryGroupingByAmount
          ? 'createRecurringDepositProduct.validation.slabAmountStart'
          : 'createRecurringDepositProduct.validation.slabPeriodStart'
      )
    if (rangeError === 'secondaryStart')
      return t(
        chart.isPrimaryGroupingByAmount
          ? 'createRecurringDepositProduct.validation.slabGroupPeriodStart'
          : 'createRecurringDepositProduct.validation.slabGroupAmountStart'
      )
    return null
  }

  const validateAccounting = () => {
    const missing = getRequiredGlMappings(form.accountingRule).some(
      ({ key }) => form.glMappings[key] === undefined
    )
    return missing
      ? t('createRecurringDepositProduct.validation.glMappingsRequired')
      : null
  }

  const steps = [
    {
      title: t('createRecurringDepositProduct.steps.details'),
      validate: validateDetails,
      component: (
        <RecurringDepositProductDetailsStep form={form} update={update} />
      ),
    },
    {
      title: t('createRecurringDepositProduct.steps.currency'),
      validate: validateCurrency,
      component: (
        <RecurringDepositProductCurrencyStep
          form={form}
          update={update}
          template={template}
        />
      ),
    },
    {
      title: t('createRecurringDepositProduct.steps.terms'),
      validate: validateTerms,
      component: (
        <RecurringDepositProductTermsStep
          form={form}
          update={update}
          template={template}
        />
      ),
    },
    {
      title: t('createRecurringDepositProduct.steps.settings'),
      validate: validateSettings,
      component: (
        <RecurringDepositProductSettingsStep
          form={form}
          update={update}
          template={template}
        />
      ),
    },
    {
      title: t('createRecurringDepositProduct.steps.interestRateChart'),
      validate: validateChart,
      component: (
        <RecurringDepositProductInterestRateChartStep
          form={form}
          update={update}
          template={template}
        />
      ),
    },
    {
      title: t('createRecurringDepositProduct.steps.charges'),
      component: (
        <RecurringDepositProductChargesStep
          form={form}
          update={update}
          template={template}
        />
      ),
    },
    {
      title: t('createRecurringDepositProduct.steps.accounting'),
      validate: validateAccounting,
      component: (
        <RecurringDepositProductAccountingStep
          form={form}
          update={update}
          template={template}
        />
      ),
    },
  ]

  /**
   * Completed steps can be reopened and edited without passing their
   * validation again, so every step is checked once more before saving.
   * Throws the first error, which the stepper shows above the buttons.
   */
  const validateAllSteps = () => {
    for (const step of steps) {
      const error = step.validate?.()
      if (error) throw new Error(`${step.title}: ${error}`)
    }
  }

  return { steps, validateAllSteps }
}
