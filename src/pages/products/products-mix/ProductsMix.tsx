/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Plus } from 'lucide-react'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import RouteSuccessMessage from '@/components/custom/route-success-message/RouteSuccessMessage'

import { getConfiguration } from '@/lib/fineract-openapi'
import { LoanProductsApi } from '@/fineract-api'

import { toPageError, type PageError, type ProductMix } from './types'

// API client instance for Loan Products
const productMixApi = new LoanProductsApi(getConfiguration())

const ProductsMix = () => {
  const navigate = useNavigate()
  const { t } = useTranslation(['products', 'common'])

  // state for storing product mixes
  const [mixes, setMixes] = useState<ProductMix[]>([])
  const [searchTerm, setSearchTerm] = useState('') // filter input
  const [page, setPage] = useState(1) // pagination current page
  const [itemsPerPage, setItemsPerPage] = useState(10) // rows per page
  const [loadError, setLoadError] = useState<PageError | null>(null)

  useEffect(() => {
    let cancelled = false
    // fetch loan products with productMixes association
    const fetchProductMixes = async () => {
      try {
        setLoadError(null)
        const res = await productMixApi.retrieveAllLoanProducts({
          params: { associations: 'productMixes' },
        })
        // Without any mixes, Fineract returns a single entry with no productId
        const data = (res.data ?? []) as unknown as ProductMix[]
        if (!cancelled) setMixes(data.filter(mix => mix.productId != null))
      } catch (err) {
        console.error('Failed to fetch product mixes', err)
        if (!cancelled) {
          setLoadError(toPageError(err, 'productMix.errors.loadFailed'))
        }
      }
    }
    fetchProductMixes()
    return () => {
      cancelled = true
    }
  }, [])

  // search filtering
  const filtered = mixes.filter(mix =>
    mix.productName?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  // pagination logic
  const totalPages = Math.max(1, Math.ceil(filtered.length / itemsPerPage))
  const paginated = filtered.slice(
    (page - 1) * itemsPerPage,
    page * itemsPerPage
  )

  // update rows per page
  const handleItemsPerPageChange = (value: string) => {
    setItemsPerPage(parseInt(value))
    setPage(1)
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      {/* Breadcrumb navigation */}
      <AppBreadCrumbs
        showTitle
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('title'), href: '/products' },
          { label: t('productsMix'), current: true },
        ]}
      />

      <RouteSuccessMessage className="mb-6" />

      {loadError && (
        <div
          role="alert"
          className="mb-6 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {'message' in loadError
            ? loadError.message
            : t(loadError.key, loadError.values ?? {})}
        </div>
      )}

      {/* Add new product mix button */}
      <div className="mb-6">
        <Button
          className="bg-[#1074b9] hover:bg-[#1074c9] cursor-pointer px-6 py-3 text-base text-white"
          onClick={() => navigate('/products/products-mix/create')}
        >
          <Plus className="mr-2" /> Add
        </Button>
      </div>

      {/* Search + Pagination Controls */}
      <div className="flex flex-wrap justify-between items-center gap-6 mb-6">
        {/* Search box */}
        <Input
          placeholder="Search Product Mix..."
          value={searchTerm}
          onChange={e => {
            setSearchTerm(e.target.value)
            setPage(1)
          }}
          className="max-w-sm h-11 text-base"
        />

        {/* Pagination size selector */}
        <div className="flex items-center gap-2">
          <Select
            value={itemsPerPage.toString()}
            onValueChange={handleItemsPerPageChange}
          >
            <SelectTrigger className="w-[140px] h-11 text-base">
              <SelectValue placeholder="Items per page" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="5">5</SelectItem>
              <SelectItem value="10">10</SelectItem>
              <SelectItem value="25">25</SelectItem>
              <SelectItem value="50">50</SelectItem>
            </SelectContent>
          </Select>

          {/* Prev/Next pagination */}
          <Button
            variant="outline"
            size="sm"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Prev
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page === totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      </div>

      {/* Table for Product Mix listing */}
      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm mt-6">
        <Table>
          <TableCaption className="text-sm text-gray-500 dark:text-gray-400 pt-6 pb-2">
            Showing {paginated.length} of {filtered.length} items • Page {page}{' '}
            of {totalPages}
          </TableCaption>
          <TableHeader>
            <TableRow className="text-base">
              <TableHead className="px-6 py-4">
                {t('productMix.columns.productName')}
              </TableHead>
              <TableHead className="px-6 py-4">
                {t('productMix.columns.restrictedProducts')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginated.map(mix => (
              <TableRow
                key={mix.productId}
                className="cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors text-base"
                onClick={() =>
                  navigate(`/products/products-mix/${mix.productId}`)
                }
              >
                <TableCell className="px-6 py-4 font-medium text-zinc-800 dark:text-zinc-100">
                  <Link
                    to={`/products/products-mix/${mix.productId}`}
                    className="hover:underline"
                    // The row navigates too
                    onClick={e => e.stopPropagation()}
                  >
                    {mix.productName}
                  </Link>
                </TableCell>
                <TableCell className="px-6 py-4 text-zinc-700 dark:text-zinc-300">
                  {mix.restrictedProducts?.map(p => p.name).join(', ')}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

export default ProductsMix
