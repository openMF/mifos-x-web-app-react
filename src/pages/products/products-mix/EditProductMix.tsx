/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { isAxiosError } from 'axios'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import type { RouteSuccessState } from '@/components/custom/route-success-message/RouteSuccessMessage'
import AppMultiSelect from '@/components/custom/select/AppMultiSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ProductMixApi } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'

import { apiErrorMessage, otherAllowedProducts, type ProductMix } from './types'

const productMixApi = new ProductMixApi(getConfiguration())

const fetchMix = async (productId: number) => {
  const res = await productMixApi.retrieveTemplate12(productId)
  return (res.data ?? {}) as unknown as ProductMix
}

const restrictedIds = (mix: ProductMix) =>
  (mix.restrictedProducts ?? []).map(p => String(p.id))

/**
 * Edits the restricted products of a product mix
 * (PUT /loanproducts/{productId}/productmix), the Edit page of the Angular web
 * app.
 */
const EditProductMix = () => {
  const { id } = useParams<{ id: string }>()
  const productId = Number(id)
  const navigate = useNavigate()
  const { t } = useTranslation(['products', 'common'])

  const [mix, setMix] = useState<ProductMix | null>(null)
  const [restrictedProducts, setRestrictedProducts] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const showMix = useCallback((data: ProductMix) => {
    setMix(data)
    setRestrictedProducts(restrictedIds(data))
  }, [])

  useEffect(() => {
    let cancelled = false
    setMix(null)
    setRestrictedProducts([])
    setError(null)
    ;(async () => {
      try {
        const data = await fetchMix(productId)
        if (cancelled) return
        if (data.productId == null) setError(t('productMix.errors.notFound'))
        else showMix(data)
      } catch (err) {
        if (!cancelled)
          setError(apiErrorMessage(err) ?? t('productMix.errors.loadFailed'))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [productId, showMix, t])

  const canSubmit = !!mix && restrictedProducts.length > 0 && !submitting

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!mix || !canSubmit) return
    setSubmitting(true)
    setError(null)
    try {
      await productMixApi.updateProductMix(productId, {
        restrictedProducts: restrictedProducts.map(Number),
      })
    } catch (err) {
      // Before FINERACT-2979, Fineract answers 501 to any update that keeps one
      // of the current restricted products
      setError(
        isAxiosError(err) && err.response?.status === 501
          ? t('productMix.errors.updateNotSupported')
          : (apiErrorMessage(err) ?? t('productMix.errors.updateFailed'))
      )
      setSubmitting(false)
      return
    }

    // A restriction applies both ways: a product is also listed here when its
    // own mix restricts this one. Fineract accepts an update without it, but
    // it stays restricted, so say so rather than report it as removed
    const removed = restrictedIds(mix).filter(
      p => !restrictedProducts.includes(p)
    )
    if (removed.length > 0) {
      const saved = await fetchMix(productId).catch(() => null)
      const kept = (saved?.restrictedProducts ?? []).filter(p =>
        removed.includes(String(p.id))
      )
      if (saved && kept.length > 0) {
        showMix(saved)
        setError(
          t('productMix.errors.restrictedByOtherMix', {
            names: kept.map(p => p.name).join(', '),
            product: saved.productName,
          })
        )
        setSubmitting(false)
        return
      }
    }

    const state: RouteSuccessState = {
      successMessage: t('productMix.updated'),
    }
    navigate(`/products/products-mix/${productId}`, { state })
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('title'), href: '/products' },
          { label: t('productsMix'), href: '/products/products-mix' },
          {
            label: mix?.productName ?? id ?? '',
            href: `/products/products-mix/${id}`,
            literal: true,
          },
          { label: t('common:actions.edit'), current: true },
        ]}
      />

      <div className="bg-white dark:bg-zinc-900 rounded-md border p-8 shadow max-w-xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">
          {t('productMix.editTitle')}
        </h2>

        <form className="space-y-6" onSubmit={handleSubmit}>
          <div className="w-full space-y-2">
            <Label htmlFor="product">{t('product')}</Label>
            <Input id="product" value={mix?.productName ?? ''} disabled />
          </div>

          <AppMultiSelect
            selectLabel={t('productMix.fields.restrictedProductsRequired')}
            selectValues={restrictedProducts}
            selectOnChange={setRestrictedProducts}
            selectPlaceholder={t(
              'productMix.placeholders.selectRestrictedProducts'
            )}
            selectOptions={
              mix
                ? [
                    ...(mix.restrictedProducts ?? []),
                    ...otherAllowedProducts(mix, productId),
                  ].map(p => ({ id: p.id ?? '', name: p.name ?? '' }))
                : []
            }
            selectClassname="w-full space-y-2"
          />

          {error && (
            <div
              role="alert"
              className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate(`/products/products-mix/${id}`)}
            >
              {t('common:actions.cancel')}
            </Button>
            <Button
              type="submit"
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
              disabled={!canSubmit}
            >
              {t('common:actions.submit')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default EditProductMix
