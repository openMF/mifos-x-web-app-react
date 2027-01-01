/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import type { AxiosError } from 'axios'

import ShareProductDetailsStep from './create-share-product-stepper/ShareProductDetailsStep'
import ShareProductCurrencyStep from './create-share-product-stepper/ShareProductCurrencyStep'
import ShareProductTermsStep from './create-share-product-stepper/ShareProductTermsStep'
import ShareProductSettingsStep from './create-share-product-stepper/ShareProductSettingsStep'
import ShareProductMarketPriceStep from './create-share-product-stepper/ShareProductMarketPriceStep'
import ShareProductChargesStep from './create-share-product-stepper/ShareProductChargesStep'
import ShareProductAccountingStep from './create-share-product-stepper/ShareProductAccountingStep'
import {
  getRequiredGlMappings,
  type FormUpdater,
  type ShareProductForm,
  type ShareProductTemplate,
} from './share-product-form'

type FineractError = {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

export const getApiErrorMessage = (err: unknown) => {
  const data = (err as AxiosError<FineractError>).response?.data
  const messages = (data?.errors ?? [])
    .map(error => error.defaultUserMessage)
    .filter(Boolean)
  return messages.length > 0 ? messages.join(' ') : data?.defaultUserMessage
}

const isBlank = (value?: string) => !value || value.trim() === ''

const isPositiveInteger = (value?: number) =>
  value !== undefined && Number.isInteger(value) && value > 0

/** Fineract leaves these fields optional, so they are checked only if entered */
const isOptionalPositiveInteger = (value?: number) =>
  value === undefined || isPositiveInteger(value)

/**
 * Fields Fineract won't let an update clear: it rejects an empty minimum or
 * maximum, and ignores a missing number of shares issued
 */
type UnclearableField = 'sharesIssued' | 'minimumShares' | 'maximumShares'

/** Periods Fineract accepts as 0 on create, which the form asks to be 1+ */
type ZeroableField = 'minimumActivePeriodForDividends' | 'lockinPeriodFrequency'

interface UseShareProductStepsArgs {
  form: ShareProductForm
  update: FormUpdater
  template?: ShareProductTemplate
  /** The saved product, when editing one */
  saved?: ShareProductForm
}

/** The steps of the share product form and their validation */
export const useShareProductSteps = ({
  form,
  update,
  template,
  saved,
}: UseShareProductStepsArgs) => {
  const { t } = useTranslation('products')

  const isCleared = (field: UnclearableField) =>
    saved?.[field] !== undefined && form[field] === undefined

  // Fineract can store a 0 that the create page doesn't allow. On edit, an
  // unchanged 0 (or, for the multiple, an unchanged stored 0 shown as empty)
  // is kept as it is rather than blocking unrelated changes
  const isUnchangedZero = (field: ZeroableField) =>
    saved?.[field] === 0 && form[field] === 0
  const isUnchangedEmptyMultiple =
    saved !== undefined &&
    saved.inMultiplesOf === undefined &&
    form.inMultiplesOf === undefined

  const validateDetails = () => {
    if (isBlank(form.name))
      return t('createShareProduct.validation.nameRequired')
    if (isBlank(form.shortName))
      return t('createShareProduct.validation.shortNameRequired')
    if (isBlank(form.description))
      return t('createShareProduct.validation.descriptionRequired')
    return null
  }

  const validateCurrency = () => {
    if (!form.currencyCode)
      return t('createShareProduct.validation.currencyRequired')
    if (form.digitsAfterDecimal === undefined || form.digitsAfterDecimal < 0)
      return t('createShareProduct.validation.decimalPlacesRequired')
    if (!isUnchangedEmptyMultiple && !isPositiveInteger(form.inMultiplesOf))
      return t('createShareProduct.validation.inMultiplesOfInvalid')
    return null
  }

  const validateTerms = () => {
    if (!isPositiveInteger(form.totalShares))
      return t('createShareProduct.validation.totalSharesRequired')
    if (isCleared('sharesIssued'))
      return t('editShareProduct.validation.sharesIssuedRequired')
    if (!isOptionalPositiveInteger(form.sharesIssued))
      return t('createShareProduct.validation.sharesIssuedInvalid')
    if (
      form.sharesIssued !== undefined &&
      form.sharesIssued > form.totalShares!
    )
      return t('createShareProduct.validation.sharesIssuedTooHigh')
    if (form.unitPrice === undefined || form.unitPrice <= 0)
      return t('createShareProduct.validation.unitPriceRequired')
    return null
  }

  const validateSettings = () => {
    const { minimumShares, nominalShares, maximumShares } = form
    if (!isPositiveInteger(nominalShares))
      return t('createShareProduct.validation.nominalSharesRequired')
    if (isCleared('minimumShares') || isCleared('maximumShares'))
      return t('editShareProduct.validation.sharesPerClientRequired')
    if (
      !isOptionalPositiveInteger(minimumShares) ||
      !isOptionalPositiveInteger(maximumShares)
    )
      return t('createShareProduct.validation.sharesPerClientInvalid')
    if (
      (minimumShares !== undefined && minimumShares > nominalShares!) ||
      (maximumShares !== undefined && nominalShares! > maximumShares)
    )
      return t('createShareProduct.validation.sharesPerClientOrder')
    if (
      form.minimumActivePeriodForDividends !== undefined &&
      ((!isPositiveInteger(form.minimumActivePeriodForDividends) &&
        !isUnchangedZero('minimumActivePeriodForDividends')) ||
        form.minimumactiveperiodFrequencyType === undefined)
    )
      return t('createShareProduct.validation.minimumActivePeriodInvalid')
    if (
      (form.lockinPeriodFrequency === undefined) !==
      (form.lockinPeriodFrequencyType === undefined)
    )
      return t('createShareProduct.validation.lockinPeriodIncomplete')
    if (
      form.lockinPeriodFrequency !== undefined &&
      !isPositiveInteger(form.lockinPeriodFrequency) &&
      !isUnchangedZero('lockinPeriodFrequency')
    )
      return t('createShareProduct.validation.lockinPeriodInvalid')
    return null
  }

  const validateAccounting = () => {
    const missing = getRequiredGlMappings(form.accountingRule).some(
      ({ key }) => form.glMappings[key] === undefined
    )
    return missing
      ? t('createShareProduct.validation.glMappingsRequired')
      : null
  }

  const steps = [
    {
      title: t('createShareProduct.steps.details'),
      validate: validateDetails,
      component: <ShareProductDetailsStep form={form} update={update} />,
    },
    {
      title: t('createShareProduct.steps.currency'),
      validate: validateCurrency,
      component: (
        <ShareProductCurrencyStep
          form={form}
          update={update}
          template={template}
        />
      ),
    },
    {
      title: t('createShareProduct.steps.terms'),
      validate: validateTerms,
      component: <ShareProductTermsStep form={form} update={update} />,
    },
    {
      title: t('createShareProduct.steps.settings'),
      validate: validateSettings,
      component: (
        <ShareProductSettingsStep
          form={form}
          update={update}
          template={template}
        />
      ),
    },
    {
      title: t('createShareProduct.steps.marketPrice'),
      component: <ShareProductMarketPriceStep form={form} update={update} />,
    },
    {
      title: t('createShareProduct.steps.charges'),
      component: (
        <ShareProductChargesStep
          form={form}
          update={update}
          template={template}
        />
      ),
    },
    {
      title: t('createShareProduct.steps.accounting'),
      validate: validateAccounting,
      component: (
        <ShareProductAccountingStep
          form={form}
          update={update}
          template={template}
        />
      ),
    },
  ]

  // Completed steps can be reopened and edited without passing their
  // validation again, so every step is checked once more before saving
  const validateAllSteps = () => {
    for (const step of steps) {
      const error = step.validate?.()
      if (error) throw new Error(`${step.title}: ${error}`)
    }
  }

  return { steps, validateAllSteps }
}
