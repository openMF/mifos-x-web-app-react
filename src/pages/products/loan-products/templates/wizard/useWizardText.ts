/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'

import type { GetLoanProductsTemplateResponse } from '@/fineract-api'
import type { FormState } from '../config/formState'
import {
  isRecalculationSource,
  recalculationOptions,
} from '../config/interestRecalculation'
import { isProgressive } from '../config/scheduleType'
import { isSemiMonthly } from '../config/semiMonthly'
import type { TemplateField } from '../config/steps'
import { repaymentCount, type FieldError } from './selectors'
import type { WizardTemplate } from './wizardReducer'
import {
  fieldLabelKey,
  optionLabelKey,
  recalculationOptionKey,
} from './wizardText'

const LAST_DAY_OF_MONTH = 31

/** The repayment frequency id whose unit a recalculation frequency counts in. */
const UNIT_OF_RECALCULATION_FREQUENCY: Readonly<Record<number, number>> = {
  2: 0,
  3: 1,
  4: 2,
}

/**
 * The words the wizard shows for its fields: labels, option names, hints and
 * errors. The Fields and Review steps share them, so a value reads the same
 * in both.
 */
export const useWizardText = (template: GetLoanProductsTemplateResponse) => {
  const { t } = useTranslation('products')
  const { t: tc } = useTranslation('common')

  const optionLabel = (field: TemplateField, value: string | number) => {
    const source = field.optionsFrom
    if (isRecalculationSource(source)) {
      // An option Fineract adds later reads as the template names it
      return t(recalculationOptionKey(source, value), {
        defaultValue:
          recalculationOptions(template)[source].find(
            option => option.id === value
          )?.name ?? String(value),
      })
    }
    switch (field.key) {
      case 'currencyCode': {
        const currency = Array.from(template.currencyOptions ?? []).find(
          option => option.code === value
        )
        return currency?.displayLabel ?? currency?.name ?? String(value)
      }
      case 'transactionProcessingStrategyCode':
        return (
          Array.from(template.transactionProcessingStrategyOptions ?? []).find(
            option => option.code === value
          )?.name ?? String(value)
        )
      case 'delinquencyBucketId':
        return value === ''
          ? t('loanProductTemplates.wizard.noneOption')
          : (Array.from(
              (template as WizardTemplate).delinquencyBucketOptions ?? []
            ).find(option => option.id === value)?.name ?? String(value))
      case 'daysInYearCustomStrategy':
        // A strategy Fineract adds later reads as the template names it
        return t(optionLabelKey(field.key, value), {
          defaultValue:
            (template as WizardTemplate).daysInYearCustomStrategyOptions?.find(
              option => option.id === value
            )?.value ?? String(value),
        })
      case 'firstRepaymentDayOfMonth':
      case 'recalculationCompoundingFrequencyOnDayType':
      case 'recalculationRestFrequencyOnDayType':
        return String(value)
      case 'secondRepaymentDayOfMonth':
        return value === LAST_DAY_OF_MONTH
          ? t('loanProductTemplates.wizard.hints.lastDayOfMonth')
          : String(value)
      default:
        return t(optionLabelKey(field.key, value))
    }
  }

  const repaymentDaysHint = (form: FormState) => {
    const first = Number(form.firstRepaymentDayOfMonth)
    const second = Number(form.secondRepaymentDayOfMonth)
    if (!form.firstRepaymentDayOfMonth || !form.secondRepaymentDayOfMonth) {
      return null
    }
    return second === LAST_DAY_OF_MONTH
      ? t('loanProductTemplates.wizard.hints.semiMonthlyDaysLastDay', {
          first,
        })
      : t('loanProductTemplates.wizard.hints.semiMonthlyDays', {
          first,
          second,
        })
  }

  /** A recalculation frequency's unit, named as the repayment unit is. */
  const recalculationUnit = (frequency: FormState[keyof FormState]) => {
    const unit = UNIT_OF_RECALCULATION_FREQUENCY[Number(frequency)]
    return unit === undefined
      ? null
      : t(optionLabelKey('repaymentFrequencyType', unit))
  }

  const hint = (field: TemplateField, form: FormState): string | null => {
    if (field.countsRepaymentPeriods) {
      const frequency = form.repaymentFrequencyType
      return frequency === null || frequency === ''
        ? null
        : t('loanProductTemplates.wizard.hints.periodUnit', {
            unit: t(
              optionLabelKey('repaymentFrequencyType', Number(frequency))
            ),
          })
    }
    switch (field.key) {
      case 'shortName':
        return t('loanProductTemplates.wizard.hints.shortName')
      case 'disbursedAmountPercentageForDownPayment':
        return t('loanProductTemplates.wizard.hints.downPayment')
      case 'loanScheduleType':
        return isProgressive(form.loanScheduleType)
          ? t('loanProductTemplates.wizard.hints.scheduleProgressive')
          : t('loanProductTemplates.wizard.hints.scheduleCumulative')
      case 'principalThresholdForLastInstallment':
        return t('loanProductTemplates.wizard.hints.principalThreshold')
      case 'recalculationRestFrequencyInterval': {
        const unit = recalculationUnit(form.recalculationRestFrequencyType)
        return unit
          ? t('loanProductTemplates.wizard.hints.recalculationInterval', {
              unit,
            })
          : null
      }
      case 'recalculationCompoundingFrequencyInterval': {
        const unit = recalculationUnit(
          form.recalculationCompoundingFrequencyType
        )
        return unit
          ? t('loanProductTemplates.wizard.hints.compoundingInterval', {
              unit,
              every: form.repaymentEvery,
            })
          : null
      }
      case 'repaymentEvery':
        return isSemiMonthly(form.repaymentFrequencyType)
          ? t('loanProductTemplates.wizard.hints.repaymentEveryLocked')
          : null
      case 'secondRepaymentDayOfMonth':
        return repaymentDaysHint(form)
      case 'maxTrancheCount':
        return t('loanProductTemplates.wizard.hints.maxTrancheCount')
      case 'allowFullTermForTranche':
        return t('loanProductTemplates.wizard.hints.allowFullTermForTranche')
      case 'outstandingLoanBalance':
        return t('loanProductTemplates.wizard.hints.outstandingLoanBalance')
      case 'disallowExpectedDisbursements':
        return t(
          'loanProductTemplates.wizard.hints.disallowExpectedDisbursements'
        )
      case 'overdueDaysForNPA':
        return t('loanProductTemplates.wizard.hints.overdueDaysForNPA')
      case 'inArrearsTolerance':
        return t('loanProductTemplates.wizard.hints.inArrearsTolerance')
      case 'mandatoryGuarantee':
        return t('loanProductTemplates.wizard.hints.mandatoryGuarantee')
      default:
        return null
    }
  }

  const errorText = (
    field: TemplateField,
    error: FieldError,
    form: FormState
  ) => {
    switch (error) {
      case 'required':
        return tc('errors.required')
      case 'maxLength':
        return tc('errors.maxLength', { max: field.maxLength })
      case 'min':
        return t('loanProductTemplates.wizard.errors.min', { min: field.min })
      case 'max':
        return t('loanProductTemplates.wizard.errors.max', { max: field.max })
      case 'repayments':
        return field.repaymentsLimit === 'below'
          ? t('loanProductTemplates.wizard.errors.belowRepayments', {
              repayments: repaymentCount(form),
            })
          : t('loanProductTemplates.wizard.errors.atMostRepayments', {
              repayments: repaymentCount(form),
            })
      case 'guaranteeSum':
        return t('loanProductTemplates.wizard.errors.guaranteeSum')
      case 'tranchesWithEqualAmortization':
        return t(
          'loanProductTemplates.wizard.errors.tranchesWithEqualAmortization'
        )
      case 'tranchesPeriod':
        return t('loanProductTemplates.wizard.errors.tranchesPeriod')
      case 'recalculationWithEqualAmortization':
        return t(
          'loanProductTemplates.wizard.errors.recalculationWithEqualAmortization'
        )
      case 'recalculationPeriod':
        return t('loanProductTemplates.wizard.errors.recalculationPeriod')
      case 'compoundingFrequency':
        return t('loanProductTemplates.wizard.errors.compoundingFrequency', {
          frequency: t(
            optionLabelKey(
              'repaymentFrequencyType',
              Number(form.repaymentFrequencyType)
            )
          ),
        })
      case 'compoundingInterval':
        return t('loanProductTemplates.wizard.errors.compoundingInterval', {
          every: form.repaymentEvery,
        })
      case 'decimals':
        return field.decimals
          ? t('loanProductTemplates.wizard.errors.decimals', {
              places: field.decimals,
            })
          : t('loanProductTemplates.wizard.errors.wholeNumber')
      case 'precision':
        return t('loanProductTemplates.wizard.errors.precision')
    }
  }

  return {
    label: (field: TemplateField) => t(fieldLabelKey(field.key)),
    optionLabel,
    hint,
    errorText,
  }
}
