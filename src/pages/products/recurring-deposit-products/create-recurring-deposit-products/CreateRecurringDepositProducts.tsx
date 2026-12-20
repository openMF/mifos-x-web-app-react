/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import MultiStepForm from '@/components/custom/multi-step-form/MultiStepForm'
import type { RouteSuccessState } from '@/components/custom/route-success-message/RouteSuccessMessage'
import {
  RecurringDepositProductApi,
  type PostRecurringDepositProductsRequest,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  buildRecurringDepositProductPayload,
  initialRecurringDepositProductForm,
  type RecurringDepositProductForm,
  type RecurringDepositProductTemplate,
} from './recurring-deposit-product-form'
import {
  getApiErrorMessage,
  useRecurringDepositProductSteps,
} from './useRecurringDepositProductSteps'

const rdApi = new RecurringDepositProductApi(getConfiguration())

const LIST_PATH = '/products/recurring-deposit-products'

const CreateRecurringDepositProducts = () => {
  const navigate = useNavigate()
  const { t } = useTranslation(['products', 'common'])

  const [template, setTemplate] = useState<RecurringDepositProductTemplate>()
  const [templateError, setTemplateError] = useState<string | null>(null)
  const [form, setForm] = useState<RecurringDepositProductForm>(
    initialRecurringDepositProductForm
  )

  const update = (patch: Partial<RecurringDepositProductForm>) =>
    setForm(prev => ({ ...prev, ...patch }))

  useEffect(() => {
    const fetchTemplate = async () => {
      try {
        const res = await rdApi.retrieveTemplate17()
        const data = res.data as unknown as RecurringDepositProductTemplate
        setTemplate(data)
        // Start from the same defaults Fineract suggests in the template
        setForm(prev => ({
          ...prev,
          currencyCode: prev.currencyCode ?? data.currency?.code,
          digitsAfterDecimal:
            prev.digitsAfterDecimal ?? data.currency?.decimalPlaces,
          interestCompoundingPeriodType:
            prev.interestCompoundingPeriodType ??
            data.interestCompoundingPeriodType?.id,
          interestPostingPeriodType:
            prev.interestPostingPeriodType ??
            data.interestPostingPeriodType?.id,
          interestCalculationType:
            prev.interestCalculationType ?? data.interestCalculationType?.id,
          interestCalculationDaysInYearType:
            prev.interestCalculationDaysInYearType ??
            data.interestCalculationDaysInYearType?.id,
        }))
      } catch (err) {
        console.error('Failed to fetch recurring deposit product template', err)
        setTemplateError(t('createRecurringDepositProduct.templateFailed'))
      }
    }
    fetchTemplate()
  }, [t])

  const { steps, validateAllSteps } = useRecurringDepositProductSteps({
    form,
    update,
    template,
  })

  const handleSubmit = async () => {
    validateAllSteps()

    // The generated request type has no lock-in, mandatory deposit, tax or
    // GL mapping fields, and types charts as a Set, which axios would send
    // as an empty object
    // TODO: drop this cast once the generated request type matches the API
    const payload = buildRecurringDepositProductPayload(
      form
    ) as unknown as PostRecurringDepositProductsRequest

    let productId: number | undefined
    try {
      const res = await rdApi.create12(payload)
      productId = res.data.resourceId
    } catch (err) {
      console.error('Failed to create recurring deposit product', err)
      throw new Error(
        getApiErrorMessage(err) ??
          t('createRecurringDepositProduct.createFailed')
      )
    }

    const state: RouteSuccessState = {
      successMessage: t('createRecurringDepositProduct.created'),
    }
    navigate(productId ? `${LIST_PATH}/${productId}/general` : LIST_PATH, {
      state,
    })
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px] text-zinc-800 dark:text-zinc-200">
      <div className="mb-8">
        <AppBreadCrumbs
          items={[
            { label: t('common:nav.home'), href: '/home' },
            { label: t('title'), href: '/products' },
            { label: t('recurringDepositProducts'), href: LIST_PATH },
            {
              label: t('createRecurringDepositProduct.breadcrumb'),
              current: true,
            },
          ]}
        />
      </div>

      <div className="bg-white dark:bg-zinc-900 border rounded-md shadow-sm p-6">
        <h1 className="text-2xl font-semibold mb-10">
          {t('createRecurringDepositProduct.heading')}
        </h1>

        {templateError && (
          <div className="mb-6 rounded-md bg-red-50 border border-red-200 px-4 py-2 text-sm text-red-600">
            {templateError}
          </div>
        )}

        <MultiStepForm
          prefix={t('createRecurringDepositProduct.prefix')}
          steps={steps}
          onSubmit={handleSubmit}
          onCancel={() => navigate(LIST_PATH)}
          submitLabel={t('createRecurringDepositProduct.submit')}
        />
      </div>
    </div>
  )
}

export default CreateRecurringDepositProducts
