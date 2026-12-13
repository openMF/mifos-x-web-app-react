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
import RouteSuccessMessage from '@/components/custom/route-success-message/RouteSuccessMessage'
import {
  GroupsApi,
  type GetGroupsPageItems,
  type GetGroupsStatus,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { useTranslation } from 'react-i18next'

/**
 * Extended interface to include fields returned by the Fineract API
 * but missing from the OpenAPI-generated GetGroupsPageItems type.
 * See: ISSUES.md → Institution Groups → /groups
 */
interface ExtendedGroupsPageItem extends GetGroupsPageItems {
  accountNo?: string
  externalId?: string
  status?: GetGroupsStatus & { value?: string }
}

import { ArrowDown, ArrowUp, ArrowUpDown, Plus, Upload } from 'lucide-react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCircle } from '@fortawesome/free-solid-svg-icons'
import { Checkbox } from '@/components/ui/checkbox'

const groupsApi = new GroupsApi(getConfiguration())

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

interface GroupsQuery {
  name: string
  externalId: string
  page: number
  itemsPerPage: number
  sort: SortState
}

// Get one page of groups from the server
const fetchGroupsPage = async ({
  name,
  externalId,
  page,
  itemsPerPage,
  sort,
}: GroupsQuery) => {
  const response = await groupsApi.retrieveAll24(
    undefined, // officeId
    undefined, // staffId
    externalId || undefined, // exact match
    name || undefined, // server matches any part of the name
    undefined, // underHierarchy
    true, // paged
    (page - 1) * itemsPerPage, // offset
    itemsPerPage, // limit
    // Without an order the server can repeat or skip groups between pages
    sort.column || 'id', // orderBy
    sort.order || 'asc' // sortOrder
  )
  const items = Array.from(
    response.data?.pageItems ?? []
  ) as ExtendedGroupsPageItem[]
  return { items, total: response.data?.totalFilteredRecords ?? items.length }
}

const statusColour = (statusId?: number) => {
  if (statusId === STATUS_ACTIVE) return 'text-green-500'
  if (statusId === STATUS_PENDING) return 'text-yellow-500'
  return 'text-zinc-400'
}

const Groups = () => {
  const navigate = useNavigate()
  const { t } = useTranslation('groups')
  const { t: tc } = useTranslation('common')

  // State for groups data
  const [groups, setGroups] = useState<ExtendedGroupsPageItem[]>([])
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
    fetchGroupsPage({
      name: debouncedSearchTerm.trim(),
      externalId: debouncedExternalIdTerm.trim(),
      page,
      itemsPerPage,
      sort,
    })
      .then(result => {
        if (cancelled) return
        setGroups(result.items)
        setTotal(result.total)
      })
      .catch(err => {
        console.error('Failed to fetch groups', err)
        if (cancelled) return
        setGroups([])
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

  // Server has no status filter for groups, so closed ones are hidden here
  const visibleGroups = showClosed
    ? groups
    : groups.filter(group => group.status?.id !== STATUS_CLOSED)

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
          { label: t('title'), href: '/groups' },
        ]}
      />

      <RouteSuccessMessage className="mb-6" />

      {/* Add Group and Import Group buttons */}
      <div className="flex gap-4 mb-6">
        <Button
          className="bg-[#1074b9] hover:bg-[#1074c9] cursor-pointer px-6 py-3 text-base text-white"
          onClick={() => navigate('/groups/create')}
        >
          <Plus className="mr-2" /> {t('addGroup')}
        </Button>

        {/* opens the bulk import page for groups, like the Angular web app */}
        <Button
          className="bg-[#1074b9] hover:bg-[#1074c9] cursor-pointer px-6 py-3 text-base text-white"
          onClick={() => navigate('/organization/bulk-import/groups')}
        >
          <Upload className="mr-2" /> {t('importGroup')}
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

      {/* Closed groups toggle */}
      <div className="flex items-center space-x-2 mb-4">
        <Checkbox
          id="closed-groups"
          checked={showClosed}
          onCheckedChange={val => setShowClosed(!!val)}
        />
        <label htmlFor="closed-groups" className="text-base dark:text-white">
          {t('showClosed')}
        </label>
      </div>

      {/* Groups Table */}
      {loading && groups.length === 0 && (
        <p className="text-center py-8 text-zinc-500">
          {tc('actions.loading')}
        </p>
      )}

      {error && (
        <p className="text-center py-8 text-red-500">{t('failedToLoad')}</p>
      )}

      {!error && !(loading && groups.length === 0) && (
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
                current: visibleGroups.length,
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
              {visibleGroups.map(group => (
                <TableRow
                  key={group.id}
                  onClick={() => navigate(`/groups/${group.id}/general`)}
                  className="cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors text-base"
                >
                  <TableCell className="px-6 py-4 font-medium">
                    {group.name}
                  </TableCell>
                  <TableCell className="px-6 py-4">
                    {group.accountNo ?? '—'}
                  </TableCell>
                  <TableCell className="px-6 py-4">
                    {group.externalId ?? '—'}
                  </TableCell>
                  <TableCell className="px-6 py-4">
                    <FontAwesomeIcon
                      icon={faCircle}
                      title={group.status?.value}
                      className={`w-4 h-4 ${statusColour(group.status?.id)}`}
                    />
                  </TableCell>
                  <TableCell className="px-6 py-4">
                    {group.officeName}
                  </TableCell>
                </TableRow>
              ))}

              {visibleGroups.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="px-6 py-6 text-center text-zinc-500"
                  >
                    {/* The page brought rows back, but all of them are closed */}
                    {groups.length === 0
                      ? tc('status.noResults')
                      : t('allClosedOnPage')}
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

export default Groups
