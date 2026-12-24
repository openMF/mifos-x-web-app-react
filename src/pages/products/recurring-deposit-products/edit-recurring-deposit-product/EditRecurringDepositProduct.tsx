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
  RecurringDepositProductApi,
  type PutRecurringDepositProductsRequest,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  buildRecurringDepositProductUpdatePayload,
  initialRecurringDepositProductForm,
  toRecurringDepositProductForm,
  withAttachedCharges,
  type RecurringDepositProductForm,
  type RecurringDepositProductResponse,
  type RecurringDepositProductTemplate,
} from '../create-recurring-deposit-products/recurring-deposit-product-form'
import {
  getApiErrorMessage,
  useRecurringDepositProductSteps,
} from '../create-recurring-deposit-products/useRecurringDepositProductSteps'

const rdApi = new RecurringDepositProductApi(getConfiguration())

const LIST_PATH = '/products/recurring-deposit-products'

const RecurringDepositProductEditor = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { t } = useTranslation(['products', 'common'])
  const viewPath = `${LIST_PATH}/${id}/general`

  const [template, setTemplate] = useState<RecurringDepositProductTemplate>()
  // The product whose load failed, so the error only shows while the route is
  // still on that product
  const [failedId, setFailedId] = useState<string>()
  const loadError = failedId !== undefined && failedId === id
  const [productName, setProductName] = useState<string>()
  const [savedDepositLimits, setSavedDepositLimits] = useState<{
    min?: number
    max?: number
  }>()
  const [form, setForm] = useState<RecurringDepositProductForm>(
    initialRecurringDepositProductForm
  )
  // The slabs the product had when the page opened, to delete the removed ones
  const [originalSlabIds, setOriginalSlabIds] = useState<number[]>([])
  // The charges the product had when the page opened, to send them only if changed
  const [originalChargeIds, setOriginalChargeIds] = useState<number[]>([])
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

  const update = (patch: Partial<RecurringDepositProductForm>) =>
    setForm(prev => ({ ...prev, ...patch }))

  useEffect(() => {
    let stale = false
    const fetchProduct = async () => {
      try {
        const [productRes, templateRes] = await Promise.all([
          rdApi.retrieveOne23(Number(id)),
          rdApi.retrieveTemplate17(),
        ])
        if (stale) return
        const product =
          productRes.data as unknown as RecurringDepositProductResponse
        const productForm = toRecurringDepositProductForm(product)
        setForm(productForm)
        setSavedDepositLimits({
          min: productForm.minDepositAmount,
          max: productForm.maxDepositAmount,
        })
        setOriginalSlabIds(
          productForm.chart.chartSlabs
            .map(slab => slab.id)
            .filter((slabId): slabId is number => slabId !== undefined)
        )
        setOriginalChargeIds(productForm.chargeIds)
        setProductName(product.name)
        setTemplate(
          withAttachedCharges(
            templateRes.data as unknown as RecurringDepositProductTemplate,
            product.charges
          )
        )
        setLoadedId(id)
        // A retry of a product that failed before has now loaded
        setFailedId(undefined)
      } catch (err) {
        console.error('Failed to fetch recurring deposit product', err)
        if (!stale) setFailedId(id)
      }
    }
    fetchProduct()
    return () => {
      stale = true
    }
  }, [id])

  const { steps, validateAllSteps } = useRecurringDepositProductSteps({
    form,
    update,
    template,
    savedDepositLimits,
  })

  const handleSubmit = async () => {
    validateAllSteps()

    // The generated request type has only a few of the fields Fineract
    // accepts, so the payload is built to match the live API instead
    const payload = buildRecurringDepositProductUpdatePayload(
      form,
      originalSlabIds,
      originalChargeIds
    ) as unknown as PutRecurringDepositProductsRequest

    const savedId = loadedId
    try {
      await rdApi.update19(Number(savedId), payload)
    } catch (err) {
      console.error('Failed to update recurring deposit product', err)
      throw new Error(
        getApiErrorMessage(err) ?? t('editRecurringDepositProduct.updateFailed')
      )
    }

    const state: RouteSuccessState = {
      successMessage: t('editRecurringDepositProduct.updated'),
    }
    if (activeId.current !== savedId) return
    navigate(`${LIST_PATH}/${savedId}/general`, { state })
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
              label: productName ?? t('common:actions.loading'),
              href: viewPath,
            },
            {
              label: t('editRecurringDepositProduct.breadcrumb'),
              current: true,
            },
          ]}
        />
      </div>

      <div className="bg-white dark:bg-zinc-900 border rounded-md shadow-sm p-6">
        <h1 className="text-2xl font-semibold mb-10">
          {t('editRecurringDepositProduct.heading')}
        </h1>

        {loadError ? (
          <div
            role="alert"
            className="mb-6 rounded-md bg-red-50 border border-red-200 px-4 py-2 text-sm text-red-600"
          >
            {t('editRecurringDepositProduct.loadFailed')}
          </div>
        ) : !template || loadedId !== id ? (
          <p className="text-sm text-muted-foreground">
            {t('common:actions.loading')}
          </p>
        ) : (
          <MultiStepForm
            prefix={t('createRecurringDepositProduct.prefix')}
            steps={steps}
            onSubmit={handleSubmit}
            onCancel={() => navigate(viewPath)}
            submitLabel={t('createRecurringDepositProduct.submit')}
          />
        )}
      </div>
    </div>
  )
}

// The route keeps this page mounted when only the product id changes, so the
// editor is keyed by id: going to another product, or back to one, starts a
// new editor, and nothing from the previous one (its values, a failed load, a
// save still in flight) can carry over
const EditRecurringDepositProduct = () => {
  const { id } = useParams()
  return <RecurringDepositProductEditor key={id} />
}

export default EditRecurringDepositProduct
