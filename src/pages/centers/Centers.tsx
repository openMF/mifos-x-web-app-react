/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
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
import { useTranslation } from 'react-i18next'

import {
  CentersApi,
  type GetCentersPageItems,
  type GetCentersStatus,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { useDebouncedValue } from '@/hooks/use-debounced-value'

/**
 * Extended interface to include fields returned by the Fineract API
 * but missing from the OpenAPI-generated GetCentersPageItems type.
 * See: ISSUES.md → Institution Centers → /centers
 */
interface ExtendedCentersPageItem extends GetCentersPageItems {
  accountNo?: string
  externalId?: string
  status?: GetCentersStatus & { value?: string }
}

import { ArrowDown, ArrowUp, ArrowUpDown, Plus, Upload } from 'lucide-react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCircle } from '@fortawesome/free-solid-svg-icons'
import { Checkbox } from '@/components/ui/checkbox'

const centersApi = new CentersApi(getConfiguration())

const STATUS_PENDING = 100
const STATUS_ACTIVE = 300
const STATUS_CLOSED = 600
// Same wait as the web app before searching
const SEARCH_DEBOUNCE_MS = 500

// Only these columns can be sorted by the server
type SortColumn = 'name' | 'officeName'

interface SortState {
  column: SortColumn | ''
  order: 'asc' | 'desc' | ''
}

const NO_SORT: SortState = { column: '', order: '' }

// Same click order as the web app: asc, then desc, then no sort
const nextSort = (sort: SortState, column: SortColumn): SortState => {
  if (sort.column !== column) return { column, order: 'asc' }
  if (sort.order === 'asc') return { column, order: 'desc' }
  return NO_SORT
}

interface CentersQuery {
  name: string
  externalId: string
  page: number
  itemsPerPage: number
  sort: SortState
}

// Get one page of centers from the server
const fetchCentersPage = async ({
  name,
  externalId,
  page,
  itemsPerPage,
  sort,
}: CentersQuery) => {
  const response = await centersApi.retrieveAll23(
    undefined, // officeId
    undefined, // staffId
    externalId || undefined, // exact match
    name ? `%${name}%` : undefined, // contains match
    undefined, // underHierarchy
    true, // paged
    (page - 1) * itemsPerPage, // offset
    itemsPerPage, // limit
    sort.column, // orderBy
    sort.order // sortOrder
  )
  const items = Array.from(
    response.data?.pageItems ?? []
  ) as ExtendedCentersPageItem[]
  return { items, total: response.data?.totalFilteredRecords ?? items.length }
}

const statusColour = (statusId?: number) => {
  if (statusId === STATUS_ACTIVE) return 'text-green-500'
  if (statusId === STATUS_PENDING) return 'text-yellow-500'
  return 'text-zinc-400'
}

const Centers = () => {
  const navigate = useNavigate()
  const { t } = useTranslation('centers')
  const { t: tc } = useTranslation('common')

  // State for centers data
  const [centers, setCenters] = useState<ExtendedCentersPageItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  // Search filter state
  const [searchTerm, setSearchTerm] = useState('')
  const [externalIdTerm, setExternalIdTerm] = useState('')
  // Pagination state
  const [page, setPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)
  const [showClosed, setShowClosed] = useState(false)
  const [sort, setSort] = useState<SortState>(NO_SORT)
  const debouncedSearchTerm = useDebouncedValue(searchTerm, SEARCH_DEBOUNCE_MS)
  const debouncedExternalIdTerm = useDebouncedValue(
    externalIdTerm,
    SEARCH_DEBOUNCE_MS
  )

  useEffect(() => {
    let cancelled = false

    setLoading(true)
    setError(false)
    fetchCentersPage({
      name: debouncedSearchTerm.trim(),
      externalId: debouncedExternalIdTerm.trim(),
      page,
      itemsPerPage,
      sort,
    })
      .then(result => {
        if (cancelled) return
        setCenters(result.items)
        setTotal(result.total)
      })
      .catch(err => {
        console.error('Failed to fetch centers', err)
        if (cancelled) return
        setCenters([])
        setTotal(0)
        setError(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [debouncedSearchTerm, debouncedExternalIdTerm, page, itemsPerPage, sort])

  // Server has no status filter for centers, so closed ones are hidden here
  const visibleCenters = showClosed
    ? centers
    : centers.filter(center => center.status?.id !== STATUS_CLOSED)

  const totalPages = Math.max(1, Math.ceil(total / itemsPerPage))
  // Wait for the search and the page to finish before moving between pages
  const searchPending =
    searchTerm !== debouncedSearchTerm ||
    externalIdTerm !== debouncedExternalIdTerm
  const pagingDisabled = loading || searchPending

  const handleItemsPerPageChange = (value: string) => {
    setItemsPerPage(parseInt(value, 10))
    setPage(1)
  }

  const handleSort = (column: SortColumn) => {
    setSort(current => nextSort(current, column))
    setPage(1)
  }

  const sortableHead = (column: SortColumn, label: string) => {
    const active = sort.column === column
    const Icon = !active
      ? ArrowUpDown
      : sort.order === 'asc'
        ? ArrowUp
        : ArrowDown
    return (
      <TableHead
        className="px-6 py-4"
        aria-sort={
          !active ? 'none' : sort.order === 'asc' ? 'ascending' : 'descending'
        }
      >
        <button
          type="button"
          onClick={() => handleSort(column)}
          className="inline-flex items-center gap-1 cursor-pointer hover:text-zinc-900 dark:hover:text-white"
        >
          {label}
          <Icon className={`h-4 w-4 ${active ? '' : 'opacity-40'}`} />
        </button>
      </TableHead>
    )
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      {/* Breadcrumbs */}
      <AppBreadCrumbs
        showTitle
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), current: true },
        ]}
      />

      {/* Add Center and Import Center buttons */}
      <div className="flex gap-4 mb-6">
        <Button
          className="bg-[#1074b9] hover:bg-[#1074c9] cursor-pointer px-6 py-3 text-base text-white"
          onClick={() => navigate('/centers/create')}
        >
          <Plus className="mr-2" /> {t('addCenter')}
        </Button>

        {/* opens the bulk import page for centers, like the Angular web app */}
        <Button
          className="bg-[#1074b9] hover:bg-[#1074c9] cursor-pointer px-6 py-3 text-base text-white"
          onClick={() => navigate('/organization/bulk-import/centers')}
        >
          <Upload className="mr-2" /> {t('importCenter')}
        </Button>
      </div>

      {/* Search + Pagination Controls */}
      <div className="flex flex-wrap justify-between items-center gap-6 mb-6">
        {/* Search inputs */}
        <div className="flex flex-wrap gap-4">
          <Input
            placeholder={t('searchPlaceholder')}
            value={searchTerm}
            onChange={e => {
              setSearchTerm(e.target.value)
              setPage(1)
            }}
            className="w-72 h-11 text-base"
          />
          <Input
            placeholder={t('searchExternalId')}
            value={externalIdTerm}
            onChange={e => {
              setExternalIdTerm(e.target.value)
              setPage(1)
            }}
            className="w-72 h-11 text-base"
          />
        </div>

        {/* Items per page + pagination */}
        <div className="flex items-center gap-2">
          <Select
            value={itemsPerPage.toString()}
            onValueChange={handleItemsPerPageChange}
          >
            <SelectTrigger className="w-[140px] h-11 text-base">
              <SelectValue placeholder={tc('pagination.itemsPerPage')} />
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
            disabled={pagingDisabled || page === 1}
            onClick={() => setPage(p => Math.max(1, p - 1))}
          >
            {tc('actions.prev')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={pagingDisabled || page >= totalPages}
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
          >
            {tc('actions.next')}
          </Button>
        </div>
      </div>

      {/* Closed centers toggle */}
      <div className="flex items-center space-x-2 mb-4">
        <Checkbox
          id="closed-centers"
          checked={showClosed}
          onCheckedChange={val => setShowClosed(!!val)}
        />
        <label htmlFor="closed-centers" className="text-base dark:text-white">
          {t('showClosed')}
        </label>
      </div>

      {/* Centers Table */}
      {loading && centers.length === 0 && (
        <p className="text-center py-8 text-zinc-500">
          {tc('actions.loading')}
        </p>
      )}

      {error && (
        <p className="text-center py-8 text-red-500">{t('failedToLoad')}</p>
      )}

      {!error && !(loading && centers.length === 0) && (
        <div
          aria-busy={loading}
          className={`bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm ${
            loading ? 'opacity-60' : ''
          }`}
        >
          <Table>
            {/* Caption */}
            <TableCaption className="text-sm text-gray-500 dark:text-gray-400 pt-6 pb-2">
              {tc('pagination.showing', {
                current: visibleCenters.length,
                total,
                page,
                pages: totalPages,
              })}
            </TableCaption>

            {/* Table Header */}
            <TableHeader>
              <TableRow className="text-base">
                {sortableHead('name', t('table.name'))}
                <TableHead className="px-6 py-4">
                  {t('table.accountNo')}
                </TableHead>
                <TableHead className="px-6 py-4">
                  {t('table.externalId')}
                </TableHead>
                <TableHead className="px-6 py-4">{t('table.status')}</TableHead>
                {sortableHead('officeName', t('table.officeName'))}
              </TableRow>
            </TableHeader>

            {/* Table Body */}
            <TableBody>
              {visibleCenters.map(center => (
                <TableRow
                  key={center.id}
                  onClick={() => navigate(`/centers/${center.id}/general`)}
                  className="cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors text-base"
                >
                  <TableCell className="px-6 py-4 font-medium">
                    {center.name}
                  </TableCell>
                  <TableCell className="px-6 py-4">
                    {center.accountNo ?? '—'}
                  </TableCell>
                  <TableCell className="px-6 py-4">
                    {center.externalId ?? '—'}
                  </TableCell>
                  <TableCell className="px-6 py-4">
                    <FontAwesomeIcon
                      icon={faCircle}
                      title={center.status?.value}
                      className={`w-4 h-4 ${statusColour(center.status?.id)}`}
                    />
                  </TableCell>
                  <TableCell className="px-6 py-4">
                    {center.officeName}
                  </TableCell>
                </TableRow>
              ))}

              {visibleCenters.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="px-6 py-6 text-center text-zinc-500"
                  >
                    {tc('status.noResults')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}

export default Centers
