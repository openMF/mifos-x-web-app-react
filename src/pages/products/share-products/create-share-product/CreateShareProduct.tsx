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
import { ProductsApi, type PostProductsTypeRequest } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  buildShareProductPayload,
  initialShareProductForm,
  type ShareProductForm,
  type ShareProductTemplate,
} from './share-product-form'
import {
  getApiErrorMessage,
  useShareProductSteps,
} from './useShareProductSteps'

const productsApi = new ProductsApi(getConfiguration())

const PRODUCT_TYPE = 'share'
const LIST_PATH = '/products/share-products'

const CreateShareProduct = () => {
  const navigate = useNavigate()
  const { t } = useTranslation('products')

  const [template, setTemplate] = useState<ShareProductTemplate>()
  const [templateError, setTemplateError] = useState<string | null>(null)
  const [form, setForm] = useState<ShareProductForm>(initialShareProductForm)

  const update = (patch: Partial<ShareProductForm>) =>
    setForm(prev => ({ ...prev, ...patch }))

  useEffect(() => {
    const fetchTemplate = async () => {
      try {
        const res = await productsApi.retrieveTemplate13(PRODUCT_TYPE)
        const data = res.data as unknown as ShareProductTemplate
        setTemplate(data)
        // Start from the first currency and period type, as the Angular app does
        const currency = data.currencyOptions?.[0]
        setForm(prev => ({
          ...prev,
          currencyCode: prev.currencyCode ?? currency?.code,
          digitsAfterDecimal:
            prev.digitsAfterDecimal ?? currency?.decimalPlaces,
          inMultiplesOf: prev.inMultiplesOf ?? currency?.inMultiplesOf,
          minimumactiveperiodFrequencyType:
            prev.minimumactiveperiodFrequencyType ??
            data.minimumActivePeriodFrequencyTypeOptions?.[0]?.id,
        }))
      } catch (err) {
        console.error('Failed to fetch share product template', err)
        setTemplateError(t('createShareProduct.templateFailed'))
      }
    }
    fetchTemplate()
  }, [t])

  const { steps, validateAllSteps } = useShareProductSteps({
    form,
    update,
    template,
  })

  const handleSubmit = async () => {
    validateAllSteps()

    // The generated request type has no share capital or GL mapping fields,
    // and types the market prices and charges as a Set, which axios would
    // send as an empty object
    const payload = buildShareProductPayload(
      form
    ) as unknown as PostProductsTypeRequest

    try {
      await productsApi.createProduct(PRODUCT_TYPE, payload)
    } catch (err) {
      console.error('Failed to create share product', err)
      throw new Error(
        getApiErrorMessage(err) ?? t('createShareProduct.createFailed')
      )
    }

    alert(t('createShareProduct.created'))
    navigate(LIST_PATH)
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px] text-zinc-800 dark:text-zinc-200">
      <div className="mb-8">
        <AppBreadCrumbs
          items={[
            { label: 'Home', href: '/home' },
            { label: t('title'), href: '/products' },
            { label: t('shareProducts'), href: LIST_PATH },
            { label: t('createShareProduct.breadcrumb'), current: true },
          ]}
        />
      </div>

      <div className="bg-white dark:bg-zinc-900 border rounded-md shadow-sm p-6">
        <h1 className="text-2xl font-semibold mb-10">
          {t('createShareProduct.heading')}
        </h1>

        {templateError && (
          <div className="mb-6 rounded-md bg-red-50 border border-red-200 px-4 py-2 text-sm text-red-600">
            {templateError}
          </div>
        )}

        <MultiStepForm
          prefix={t('createShareProduct.prefix')}
          steps={steps}
          onSubmit={handleSubmit}
          onCancel={() => navigate(LIST_PATH)}
          submitLabel={t('createShareProduct.submit')}
        />
      </div>
    </div>
  )
}

export default CreateShareProduct
