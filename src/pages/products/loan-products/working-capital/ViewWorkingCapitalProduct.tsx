/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Copy, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslation } from 'react-i18next'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import AppTabs from '@/components/custom/tabs/AppTabs'
import EntityDatatableTab from '@/components/datatables/EntityDatatableTab'
import { useEntityDatatablesState } from '@/components/datatables/useEntityDatatables'
import { usePermissions } from '@/hooks/use-permissions'
import { APP_TABLE, productTypeQuery } from '../productType'
import WorkingCapitalProductSummary from './WorkingCapitalProductSummary'
import {
  getWorkingCapitalProduct,
  type WorkingCapitalProduct,
} from './workingCapitalProductsApi'

const QUERY = productTypeQuery('working-capital')

/**
 * A working capital product: the General tab with the product summary, and
 * one tab per data table registered against m_wc_loan_product that the user
 * may read, like the Angular web app's view-loan-product.
 */
const ViewWorkingCapitalProduct = () => {
  const { id, datatableName } = useParams()
  const { t } = useTranslation('products')
  const { t: tc } = useTranslation('common')
  const { can } = usePermissions()
  const { datatables: registered, loaded: datatablesLoaded } =
    useEntityDatatablesState(APP_TABLE['working-capital'])
  const datatables = registered.filter(datatable =>
    can(`READ_${datatable.name}`)
  )
  // The data table API is keyed by table name and id alone, so a table the
  // URL names that isn't a readable working capital product table would read
  // another entity's entries under this product (e.g. client 2's)
  const datatable = datatables.find(({ name }) => name === datatableName)
  // Kept with the id it was loaded for, so another product's id never shows
  // the previous product
  const [loaded, setLoaded] = useState<{
    id?: string
    product?: WorkingCapitalProduct
    failed?: boolean
  }>({})

  useEffect(() => {
    const controller = new AbortController()
    getWorkingCapitalProduct(Number(id), controller.signal)
      .then(product => setLoaded({ id, product }))
      .catch(err => {
        if (controller.signal.aborted) return
        console.error('Failed to fetch working capital product', err)
        setLoaded({ id, failed: true })
      })
    return () => controller.abort()
  }, [id])

  const current = loaded.id === id ? loaded : {}
  const product = current.product
  const base = `products/loan-products/${id}`

  return (
    <div className="min-h-screen px-6 py-10 bg-gray-50 dark:bg-zinc-900">
      <AppBreadCrumbs
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/products' },
          { label: t('loanProducts'), href: `/products/loan-products${QUERY}` },
          { label: product?.name ?? '…', current: true, literal: true },
        ]}
      />

      {product && (
        <h1 className="text-xl font-semibold mb-4">
          {t('workingCapitalProducts.view.heading', { name: product.name })}
        </h1>
      )}

      {/* Same buttons and permissions as the Angular General tab */}
      {product && !datatableName && (
        <div className="mb-4 flex justify-end gap-3">
          {can('UPDATE_LOANPRODUCT') && (
            <Button asChild>
              <Link to={`/products/loan-products/${id}/edit${QUERY}`}>
                <Pencil /> {t('workingCapitalProducts.actions.edit')}
              </Link>
            </Button>
          )}
          {can('CREATE_LOANPRODUCT') && (
            <Button asChild>
              <Link to={`/products/loan-products/${id}/clone${QUERY}`}>
                <Copy /> {t('workingCapitalProducts.actions.clone')}
              </Link>
            </Button>
          )}
        </div>
      )}

      <AppTabs
        tabs={[
          { label: tc('fields.general'), href: `${base}/general${QUERY}` },
          ...datatables.map(datatable => ({
            label: datatable.label,
            href: `${base}/datatables/${encodeURIComponent(datatable.name)}${QUERY}`,
          })),
        ]}
      />

      <div className="mt-4">
        {datatableName && current.failed ? (
          <p role="alert" className="p-10 text-center text-red-600">
            {t('workingCapitalProducts.view.loadFailed')}
          </p>
        ) : datatableName && !datatablesLoaded ? (
          <div className="p-10 text-center">{tc('status.loading')}</div>
        ) : datatableName && !datatable ? (
          <Navigate to={`/${base}/general${QUERY}`} replace />
        ) : datatable ? (
          <div className="bg-white dark:bg-zinc-800 rounded-md border p-6 border-zinc-200 dark:border-zinc-700 shadow-sm">
            <EntityDatatableTab
              // Another product or table remounts it, so an open dialog or a
              // save still in flight never lands on the next product's entries
              key={`${id}:${datatable.name}`}
              entityId={Number(id)}
              datatableName={datatable.name}
            />
          </div>
        ) : product ? (
          <WorkingCapitalProductSummary product={product} />
        ) : current.failed ? (
          <p role="alert" className="p-10 text-center text-red-600">
            {t('workingCapitalProducts.view.loadFailed')}
          </p>
        ) : (
          <div className="p-10 text-center">{tc('status.loading')}</div>
        )}
      </div>
    </div>
  )
}

export default ViewWorkingCapitalProduct
