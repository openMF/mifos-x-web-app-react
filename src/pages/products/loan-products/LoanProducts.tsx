/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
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

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { getConfiguration } from '@/lib/fineract-openapi'
import { LoanProductsApi } from '@/fineract-api'
import { formatDate } from '@/lib/date-utils'
import { usePermissions } from '@/hooks/use-permissions'

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCircle } from '@fortawesome/free-solid-svg-icons'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Banknote,
  CalendarCheck,
  CalendarDays,
  ChevronDown,
} from 'lucide-react'
import { hasActiveTemplate } from './templates/config/productCards'
import {
  PRODUCT_TYPE_PARAM,
  PRODUCT_TYPES,
  productTypeFromParam,
  productTypeQuery,
  type ProductType,
} from './productType'
import { listWorkingCapitalProducts } from './working-capital/workingCapitalProductsApi'

// API instance
const LoanProductApi = new LoanProductsApi(getConfiguration())

/** What the list shows of a loan or working capital product */
type ProductRow = {
  id?: number
  name?: string
  shortName?: string
  /** Fineract sends closeDate; the generated client wrongly calls it endDate */
  closeDate?: number[] | string
  status?: string
}

const fetchProducts = async (
  type: ProductType,
  signal: AbortSignal
): Promise<ProductRow[]> =>
  type === 'working-capital'
    ? listWorkingCapitalProducts(signal)
    : ((await LoanProductApi.retrieveAllLoanProducts({ signal })).data ?? [])

const LoanProducts = () => {
  // The product type comes from ?productType, so links and Back keep it
  const [searchParams, setSearchParams] = useSearchParams()
  const productType = productTypeFromParam(searchParams.get(PRODUCT_TYPE_PARAM))
  // The rows remember the type they were loaded for: a row links to its own
  // product, even while the other type is loading
  const [loaded, setLoaded] = useState<{
    type: ProductType
    rows: ProductRow[]
  }>({ type: productType, rows: [] })
  const [searchTerm, setSearchTerm] = useState('')
  const [page, setPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)
  const navigate = useNavigate()
  const { t } = useTranslation('products')
  const { t: tc } = useTranslation('common')
  const { can } = usePermissions()

  // Load the products of the selected type; a response for a type no longer
  // selected is dropped, so it can't replace the rows on screen
  useEffect(() => {
    const controller = new AbortController()
    fetchProducts(productType, controller.signal)
      .then(rows => {
        if (!controller.signal.aborted) setLoaded({ type: productType, rows })
      })
      .catch(err => {
        if (!controller.signal.aborted)
          console.error('Failed to fetch loan products', err)
      })
    return () => controller.abort()
  }, [productType])

  const products = loaded.type === productType ? loaded.rows : []

  const handleProductTypeChange = (value: string) => {
    setSearchParams(
      params => {
        const next = new URLSearchParams(params)
        if (value === 'working-capital')
          next.set(PRODUCT_TYPE_PARAM, 'working-capital')
        else next.delete(PRODUCT_TYPE_PARAM)
        return next
      },
      { replace: true }
    )
    setPage(1)
  }

  // Filter by name/shortName
  const filtered = products.filter(
    acc =>
      acc.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      acc.shortName?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  // Pagination helpers
  const totalPages = Math.max(1, Math.ceil(filtered.length / itemsPerPage))
  // The URL can change the type under a later page, e.g. on Back
  const currentPage = Math.min(page, totalPages)
  const paginated = filtered.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  )

  const handleItemsPerPageChange = (value: string) => {
    setItemsPerPage(parseInt(value))
    setPage(1)
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      {/* Breadcrumbs */}
      <AppBreadCrumbs
        showTitle
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/products' },
          { label: t('loanProducts'), current: true },
        ]}
      />

      {/* Create menu, the same entries as the Angular web app */}
      {can('CREATE_LOANPRODUCT') && (
        <div className="mb-6">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className="bg-[#1074b9] hover:bg-[#1074c9] cursor-pointer px-6 py-3 text-base text-white">
                {tc('actions.create')} <ChevronDown className="ml-2" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem
                onSelect={() =>
                  navigate('/products/loan-products/create/classic')
                }
              >
                <CalendarDays /> {t('loanProductTemplates.menu.classic')}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() =>
                  navigate(
                    `/products/loan-products/create/classic${productTypeQuery('working-capital')}`
                  )
                }
              >
                <Banknote /> {t('workingCapitalProducts.actions.create')}
              </DropdownMenuItem>
              {/* Offered once a template can be opened, see hasActiveTemplate */}
              {hasActiveTemplate() && (
                <DropdownMenuItem
                  onSelect={() => navigate('/products/loan-products/create')}
                >
                  <CalendarCheck /> {t('loanProductTemplates.menu.convenient')}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      {/* Search, product type & pagination controls */}
      <div className="flex flex-wrap justify-between items-center gap-6 mb-6">
        {/* Search input */}
        <div className="flex flex-wrap items-end gap-4">
          <Input
            placeholder="Search Loan Products..."
            value={searchTerm}
            onChange={e => {
              setSearchTerm(e.target.value)
              setPage(1)
            }}
            className="max-w-sm h-11 text-base"
          />

          {/* Loan or working capital products, like the Angular web app */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="loan-products-product-type"
              className="text-xs text-zinc-500 dark:text-zinc-400"
            >
              {t('workingCapitalProducts.productType.label')}
            </label>
            <Select value={productType} onValueChange={handleProductTypeChange}>
              <SelectTrigger
                id="loan-products-product-type"
                className="w-[200px] h-11 text-base"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRODUCT_TYPES.map(type => (
                  <SelectItem key={type} value={type}>
                    {t(`workingCapitalProducts.productType.options.${type}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Page size dropdown + navigation */}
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

          <Button
            variant="outline"
            size="sm"
            disabled={currentPage === 1}
            onClick={() => setPage(currentPage - 1)}
          >
            Prev
          </Button>

          <Button
            variant="outline"
            size="sm"
            disabled={currentPage === totalPages}
            onClick={() => setPage(currentPage + 1)}
          >
            Next
          </Button>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm mt-6">
        <Table>
          {/* Table caption */}
          <TableCaption className="text-sm text-gray-500 dark:text-gray-400 pt-6 pb-2">
            Showing {paginated.length} of {filtered.length} items • Page{' '}
            {currentPage} of {totalPages}
          </TableCaption>

          {/* Table header */}
          <TableHeader>
            <TableRow className="text-base">
              <TableHead className="px-6 py-4">Name</TableHead>
              <TableHead className="px-6 py-4">Short Name</TableHead>
              <TableHead className="px-6 py-4">Expiry Date</TableHead>
              <TableHead className="px-6 py-4">Status</TableHead>
            </TableRow>
          </TableHeader>

          {/* Table body */}
          <TableBody>
            {paginated.map(loan => (
              <TableRow
                key={loan.id}
                onClick={() =>
                  navigate(
                    `/products/loan-products/${loan.id}/general${productTypeQuery(loaded.type)}`
                  )
                }
                className="cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors text-base"
              >
                {/* Product Name */}
                <TableCell className="px-6 py-4 font-medium text-zinc-800 dark:text-zinc-100">
                  {loan.name}
                </TableCell>

                {/* Short Name */}
                <TableCell className="px-6 py-4 text-zinc-700 dark:text-zinc-200">
                  {loan.shortName}
                </TableCell>

                {/* Expiry Date */}
                <TableCell className="px-6 py-4 text-zinc-700 dark:text-zinc-200">
                  {formatDate(loan.closeDate)}
                </TableCell>

                {/* Status - active/inactive indicator */}
                <TableCell className="px-6 py-4">
                  <FontAwesomeIcon
                    icon={faCircle}
                    className={
                      loan.status == 'loanProduct.active'
                        ? 'text-green-500 w-4 h-4'
                        : 'text-gray-500 w-4 h-4'
                    }
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

export default LoanProducts
