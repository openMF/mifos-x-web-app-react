/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import MultiStepForm from '@/components/custom/multi-step-form/MultiStepForm'
import type { RouteSuccessState } from '@/components/custom/route-success-message/RouteSuccessMessage'
import {
  ProductsApi,
  type PutProductsTypeProductIdRequest,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  buildShareProductUpdatePayload,
  initialShareProductForm,
  toShareProductForm,
  type ShareProductForm,
  type ShareProductResponse,
  type ShareProductTemplate,
} from '../create-share-product/share-product-form'
import {
  getApiErrorMessage,
  useShareProductSteps,
} from '../create-share-product/useShareProductSteps'

const productsApi = new ProductsApi(getConfiguration())

const PRODUCT_TYPE = 'share'
const LIST_PATH = '/products/share-products'

const EditShareProduct = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { t } = useTranslation(['products', 'common'])
  const viewPath = `${LIST_PATH}/${id}`

  const [template, setTemplate] = useState<ShareProductTemplate>()
  const [loadError, setLoadError] = useState(false)
  const [productName, setProductName] = useState<string>()
  const [form, setForm] = useState<ShareProductForm>(initialShareProductForm)
  // The product as saved, for the fields Fineract won't let an update clear
  // and to tell whether the charges changed
  const [saved, setSaved] = useState<ShareProductForm>()
  // The product the form holds. Until the product in the route has loaded,
  // the form is hidden, so another product's values can't be edited or saved
  const [loadedId, setLoadedId] = useState<string>()
  // The product this editor is open for; cleared when the user leaves it, so
  // a save that finishes afterwards doesn't redirect them back
  const activeId = useRef<string | undefined>(id)

  useEffect(() => {
    activeId.current = id
    return () => {
      activeId.current = undefined
    }
  }, [id])

  const update = (patch: Partial<ShareProductForm>) =>
    setForm(prev => ({ ...prev, ...patch }))

  useEffect(() => {
    let stale = false
    setLoadError(false)
    const fetchProduct = async () => {
      try {
        const [productRes, templateRes] = await Promise.all([
          productsApi.retrieveProduct(Number(id), PRODUCT_TYPE),
          productsApi.retrieveTemplate13(PRODUCT_TYPE),
        ])
        if (stale) return
        const product = productRes.data as unknown as ShareProductResponse
        const productForm = toShareProductForm(product)
        setForm(productForm)
        setSaved(productForm)
        setProductName(product.name)
        setTemplate(templateRes.data as unknown as ShareProductTemplate)
        setLoadedId(id)
      } catch (err) {
        console.error('Failed to fetch share product', err)
        if (!stale) setLoadError(true)
      }
    }
    fetchProduct()
    return () => {
      stale = true
    }
  }, [id])

  const { steps, validateAllSteps } = useShareProductSteps({
    form,
    update,
    template,
    saved,
  })

  const handleSubmit = async () => {
    validateAllSteps()

    // The generated request type has none of the share product fields, so
    // the payload is built to match the live API instead
    const payload = buildShareProductUpdatePayload(
      form,
      saved!
    ) as unknown as PutProductsTypeProductIdRequest

    const savedId = loadedId
    try {
      await productsApi.updateProduct(PRODUCT_TYPE, Number(savedId), payload)
    } catch (err) {
      console.error('Failed to update share product', err)
      throw new Error(
        getApiErrorMessage(err) ?? t('editShareProduct.updateFailed')
      )
    }

    const state: RouteSuccessState = {
      successMessage: t('editShareProduct.updated'),
    }
    if (activeId.current !== savedId) return
    navigate(`${LIST_PATH}/${savedId}`, { state })
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px] text-zinc-800 dark:text-zinc-200">
      <div className="mb-8">
        <AppBreadCrumbs
          items={[
            { label: t('common:nav.home'), href: '/home' },
            { label: t('title'), href: '/products' },
            { label: t('shareProducts'), href: LIST_PATH },
            {
              label: productName ?? t('common:actions.loading'),
              href: viewPath,
            },
            { label: t('editShareProduct.breadcrumb'), current: true },
          ]}
        />
      </div>

      <div className="bg-white dark:bg-zinc-900 border rounded-md shadow-sm p-6">
        <h1 className="text-2xl font-semibold mb-10">
          {t('editShareProduct.heading')}
        </h1>

        {loadError ? (
          <div
            role="alert"
            className="mb-6 rounded-md bg-red-50 border border-red-200 px-4 py-2 text-sm text-red-600"
          >
            {t('editShareProduct.loadFailed')}
          </div>
        ) : !template || loadedId !== id ? (
          <p className="text-sm text-muted-foreground">
            {t('common:actions.loading')}
          </p>
        ) : (
          <MultiStepForm
            prefix={t('createShareProduct.prefix')}
            steps={steps}
            onSubmit={handleSubmit}
            onCancel={() => navigate(viewPath)}
            submitLabel={t('createShareProduct.submit')}
          />
        )}
      </div>
    </div>
  )
}

export default EditShareProduct
