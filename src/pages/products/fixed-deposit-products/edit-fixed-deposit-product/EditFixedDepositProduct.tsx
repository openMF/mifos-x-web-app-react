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
  FixedDepositProductApi,
  type PutFixedDepositProductsProductIdRequest,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  buildFixedDepositProductUpdateRequest,
  createInitialForm,
  toFixedDepositProductForm,
  withAttachedCharges,
  type FixedDepositProductForm,
  type FixedDepositProductResponse,
  type FixedDepositProductTemplate,
} from '../create-fixed-deposit-product/fixed-deposit-product-form'
import {
  fineractErrorMessage,
  useFixedDepositProductSteps,
} from '../create-fixed-deposit-product/useFixedDepositProductSteps'

const fdApi = new FixedDepositProductApi(getConfiguration())

const LIST_PATH = '/products/fixed-deposit-products'

const FixedDepositProductEditor = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { t } = useTranslation('products')
  const { t: tc } = useTranslation('common')
  const viewPath = `${LIST_PATH}/${id}/general`
  const [template, setTemplate] = useState<FixedDepositProductTemplate>()
  const [loadError, setLoadError] = useState(false)
  const [productName, setProductName] = useState<string>()
  const [formData, setFormData] =
    useState<FixedDepositProductForm>(createInitialForm)
  // The slabs the product had when the page opened, to delete the removed ones
  const [originalSlabIds, setOriginalSlabIds] = useState<number[]>([])
  // The charges the product had when the page opened, to send them only if changed
  const [originalChargeIds, setOriginalChargeIds] = useState<number[]>([])
  // The deposit limits the product was saved with, which can't be cleared
  const [savedDepositLimits, setSavedDepositLimits] = useState<{
    min?: number
    max?: number
  }>()
  // The product this editor is open for; cleared when the user leaves it, so a save that
  // finishes afterwards doesn't redirect them back
  const activeId = useRef<string | undefined>(id)

  useEffect(() => {
    activeId.current = id
    return () => {
      activeId.current = undefined
    }
  }, [id])

  useEffect(() => {
    let stale = false
    const fetchProduct = async () => {
      try {
        const [productResponse, templateResponse] = await Promise.all([
          fdApi.retrieveOne20(Number(id)),
          fdApi.retrieveTemplate15(),
        ])
        if (stale) return
        const product =
          productResponse.data as unknown as FixedDepositProductResponse
        const form = toFixedDepositProductForm(product)
        setFormData(form)
        setOriginalSlabIds(
          form.chart.chartSlabs
            .map(slab => slab.id)
            .filter((slabId): slabId is number => slabId !== undefined)
        )
        setOriginalChargeIds(form.chargeIds)
        setSavedDepositLimits({
          min: form.minDepositAmount,
          max: form.maxDepositAmount,
        })
        setProductName(product.name)
        // The spec types this response as a string, but it is the template JSON
        setTemplate(
          withAttachedCharges(
            templateResponse.data as unknown as FixedDepositProductTemplate,
            product.charges
          )
        )
      } catch (err) {
        console.error('Failed to fetch Fixed Deposit Product', err)
        if (!stale) setLoadError(true)
      }
    }
    fetchProduct()
    return () => {
      stale = true
    }
  }, [id])

  const { steps, validateAllSteps } = useFixedDepositProductSteps({
    formData,
    onChange: setFormData,
    template,
    savedDepositLimits,
  })

  const handleSubmit = async () => {
    validateAllSteps()
    const submittedId = id
    try {
      const request = buildFixedDepositProductUpdateRequest(
        formData,
        originalSlabIds,
        originalChargeIds
      ) as unknown as PutFixedDepositProductsProductIdRequest
      await fdApi.update17(Number(submittedId), request)
      if (activeId.current !== submittedId) return
      const state: RouteSuccessState = {
        successMessage: t('editFixedDepositProduct.success'),
      }
      navigate(viewPath, { state })
    } catch (error) {
      // Thrown back to the stepper, which shows it above the buttons
      throw new Error(
        fineractErrorMessage(
          error,
          t('editFixedDepositProduct.errors.updateFailed')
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
            { label: productName ?? tc('actions.loading'), href: viewPath },
            { label: tc('actions.edit'), current: true },
          ]}
        />
      </div>

      <div className="bg-white dark:bg-zinc-900 border rounded-md shadow-sm p-6">
        <h1 className="text-2xl font-semibold mb-10">
          {t('editFixedDepositProduct.title')}
        </h1>
        {loadError ? (
          <p role="alert" className="text-sm text-red-600">
            {t('editFixedDepositProduct.errors.loadFailed')}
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
            onCancel={() => navigate(viewPath)}
            submitLabel={tc('actions.submit')}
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
const EditFixedDepositProduct = () => {
  const { id } = useParams()
  return <FixedDepositProductEditor key={id} />
}

export default EditFixedDepositProduct
