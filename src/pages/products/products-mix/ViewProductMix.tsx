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
import { Pencil, Trash2 } from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { HasPermission } from '@/components/custom/permissions/PermissionGuard'
import RouteSuccessMessage, {
  type RouteSuccessState,
} from '@/components/custom/route-success-message/RouteSuccessMessage'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { ProductMixApi } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'

import {
  otherAllowedProducts,
  toPageError,
  type PageError,
  type ProductMix,
  type ProductOption,
} from './types'

const productMixApi = new ProductMixApi(getConfiguration())

const ProductList = ({
  title,
  products,
}: {
  title: string
  products: ProductOption[]
}) => {
  const { t } = useTranslation('products')
  return (
    <section
      aria-label={title}
      className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm"
    >
      <h2 className="px-6 py-4 text-base font-semibold border-b border-zinc-200 dark:border-zinc-700">
        {title}
      </h2>
      {products.length === 0 ? (
        <p className="px-6 py-4 text-zinc-600 dark:text-zinc-300">
          {t('productMix.noProducts')}
        </p>
      ) : (
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-700">
          {products.map(p => (
            <li key={p.id} className="px-6 py-4">
              {p.name}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/**
 * Shows the restricted and allowed products of a product mix, with Edit and
 * Delete, as the View page of the Angular web app.
 */
const ViewProductMix = () => {
  const { id } = useParams<{ id: string }>()
  const productId = Number(id)
  const navigate = useNavigate()
  const { t } = useTranslation(['products', 'common'])

  const [mix, setMix] = useState<ProductMix | null>(null)
  const [error, setError] = useState<PageError | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<PageError | null>(null)
  // Changes with the product and on unmount, so that a request which answers
  // later can tell that the user has moved on
  const visit = useRef<object | null>(null)

  const errorText = (err: PageError) =>
    'message' in err ? err.message : t(err.key, err.values ?? {})

  useEffect(() => {
    const thisVisit = {}
    visit.current = thisVisit
    setMix(null)
    setError(null)
    setConfirmOpen(false)
    setDeleting(false)
    setDeleteError(null)
    ;(async () => {
      try {
        const res = await productMixApi.retrieveTemplate12(productId)
        if (visit.current !== thisVisit) return
        const data = (res.data ?? {}) as unknown as ProductMix
        if (data.productId == null)
          setError({ key: 'productMix.errors.notFound' })
        else setMix(data)
      } catch (err) {
        if (visit.current === thisVisit)
          setError(toPageError(err, 'productMix.errors.loadFailed'))
      }
    })()
    return () => {
      visit.current = null
    }
  }, [productId])

  const handleDelete = async () => {
    if (deleting) return
    const thisVisit = visit.current
    setDeleting(true)
    setDeleteError(null)
    try {
      await productMixApi.deleteProductMix(productId)
      if (visit.current !== thisVisit) return
      const state: RouteSuccessState = {
        successMessage: t('productMix.deleted'),
      }
      navigate('/products/products-mix', { state })
    } catch (err) {
      if (visit.current !== thisVisit) return
      setDeleteError(toPageError(err, 'productMix.errors.deleteFailed'))
      setDeleting(false)
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        showTitle
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('title'), href: '/products' },
          { label: t('productsMix'), href: '/products/products-mix' },
          { label: mix?.productName ?? id ?? '', current: true, literal: true },
        ]}
      />

      <RouteSuccessMessage className="mb-6" />

      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {errorText(error)}
        </div>
      )}

      {mix && (
        <>
          <div className="flex flex-wrap justify-end gap-3 mb-6">
            <HasPermission permission="UPDATE_PRODUCTMIX">
              <Button
                className="bg-[#1074b9] hover:bg-[#1074c9] text-white cursor-pointer"
                onClick={() =>
                  navigate(`/products/products-mix/${productId}/edit`)
                }
              >
                <Pencil className="mr-2 h-4 w-4" />
                {t('common:actions.edit')}
              </Button>
            </HasPermission>
            <HasPermission permission="DELETE_PRODUCTMIX">
              <AlertDialog
                open={confirmOpen}
                onOpenChange={open => {
                  if (deleting) return
                  setConfirmOpen(open)
                  setDeleteError(null)
                }}
              >
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" className="cursor-pointer">
                    <Trash2 className="mr-2 h-4 w-4" />
                    {t('common:actions.delete')}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      {t('productMix.deleteTitle')}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      {t('productMix.deleteConfirm', { name: mix.productName })}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  {deleteError && (
                    <p
                      role="alert"
                      className="text-sm text-red-700 dark:text-red-300"
                    >
                      {errorText(deleteError)}
                    </p>
                  )}
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={deleting}>
                      {t('common:actions.cancel')}
                    </AlertDialogCancel>
                    <AlertDialogAction
                      className="bg-red-600 hover:bg-red-700 text-white"
                      disabled={deleting}
                      onClick={e => {
                        // Keeps the dialog open until Fineract has answered
                        e.preventDefault()
                        handleDelete()
                      }}
                    >
                      {t('common:actions.delete')}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </HasPermission>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <ProductList
              title={t('productMix.columns.restrictedProducts')}
              products={mix.restrictedProducts ?? []}
            />
            <ProductList
              title={t('productMix.columns.allowedProducts')}
              products={otherAllowedProducts(mix, productId)}
            />
          </div>
        </>
      )}
    </div>
  )
}

export default ViewProductMix
