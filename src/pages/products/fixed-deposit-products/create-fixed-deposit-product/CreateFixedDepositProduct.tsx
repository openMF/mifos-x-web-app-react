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
  FixedDepositProductApi,
  type PostFixedDepositProductsRequest,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  applyTemplateDefaults,
  buildFixedDepositProductRequest,
  createInitialForm,
  type FixedDepositProductForm,
  type FixedDepositProductTemplate,
} from './fixed-deposit-product-form'
import {
  fineractErrorMessage,
  useFixedDepositProductSteps,
} from './useFixedDepositProductSteps'

const fdApi = new FixedDepositProductApi(getConfiguration())

const LIST_PATH = '/products/fixed-deposit-products'

const CreateFixedDepositProduct = () => {
  const navigate = useNavigate()
  const { t } = useTranslation('products')
  const { t: tc } = useTranslation('common')
  const [template, setTemplate] = useState<FixedDepositProductTemplate>()
  const [templateError, setTemplateError] = useState(false)
  const [formData, setFormData] =
    useState<FixedDepositProductForm>(createInitialForm)

  useEffect(() => {
    let stale = false
    const fetchTemplate = async () => {
      try {
        const response = await fdApi.retrieveTemplate15()
        if (stale) return
        // The spec types this response as a string, but it is the template JSON
        const data = response.data as unknown as FixedDepositProductTemplate
        setTemplate(data)
        setFormData(form => applyTemplateDefaults(form, data))
      } catch (err) {
        console.error('Failed to fetch Fixed Deposit Product template', err)
        if (!stale) setTemplateError(true)
      }
    }
    fetchTemplate()
    return () => {
      stale = true
    }
  }, [])

  const { steps, validateAllSteps } = useFixedDepositProductSteps({
    formData,
    onChange: setFormData,
    template,
  })

  const handleSubmit = async () => {
    validateAllSteps()
    try {
      // The spec models charts as a Set and leaves out fields such as
      // depositAmount, so the request is built to match the live API instead
      const request = buildFixedDepositProductRequest(
        formData
      ) as unknown as PostFixedDepositProductsRequest
      const response = await fdApi.create11(request)
      const productId = response.data?.resourceId
      const state: RouteSuccessState = {
        successMessage: t('createFixedDepositProduct.success'),
      }
      navigate(productId ? `${LIST_PATH}/${productId}/general` : LIST_PATH, {
        state,
      })
    } catch (error) {
      // Thrown back to the stepper, which shows it above the buttons
      throw new Error(
        fineractErrorMessage(
          error,
          t('createFixedDepositProduct.errors.createFailed')
        )
      )
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px] text-zinc-800 dark:text-zinc-200">
      <div className="mb-8">
        <AppBreadCrumbs
          items={[
            { label: tc('nav.home'), href: '/home' },
            { label: t('title'), href: '/products' },
            { label: t('fixedDepositProducts'), href: LIST_PATH },
            { label: tc('actions.create'), current: true },
          ]}
        />
      </div>

      <div className="bg-white dark:bg-zinc-900 border rounded-md shadow-sm p-6">
        <h1 className="text-2xl font-semibold mb-10">
          {t('createFixedDepositProduct.title')}
        </h1>
        {templateError ? (
          <p role="alert" className="text-sm text-red-600">
            {t('createFixedDepositProduct.errors.templateFailed')}
          </p>
        ) : !template ? (
          <p className="text-sm text-muted-foreground">
            {tc('actions.loading')}
          </p>
        ) : (
          <MultiStepForm
            prefix={t('createFixedDepositProduct.stepPrefix')}
            steps={steps}
            onSubmit={handleSubmit}
            onCancel={() => navigate(LIST_PATH)}
            submitLabel={tc('actions.submit')}
          />
        )}
      </div>
    </div>
  )
}

export default CreateFixedDepositProduct
