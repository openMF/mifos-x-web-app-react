/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowUp, ArrowUpDown, Plus, Trash2 } from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { usePermissions } from '@/hooks/use-permissions'
import { datatableErrorMessage } from '@/lib/datatables-api'
import {
  captureTarget,
  isCurrentTarget,
  type RequestTarget,
} from '@/lib/http-client'
import {
  breachConflict,
  deleteBreach,
  listBreaches,
  type Breach,
} from './breachesApi'
import {
  BREACH_COLUMNS,
  filterBreaches,
  sortBreaches,
  type BreachColumn,
  type BreachLabels,
  type BreachSort,
} from './breachList'
import { useBreachText } from './useBreachText'

const PATH = '/products/breach-configurations'
const PAGE_SIZES = [10, 25, 50, 100]

const BreachConfigurations = () => {
  const navigate = useNavigate()
  const { t } = useTranslation('products')
  const { t: tc } = useTranslation('common')
  const { can } = usePermissions()
  const text = useBreachText()

  const [breaches, setBreaches] = useState<Breach[]>([])
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>(
    'loading'
  )
  const [searchTerm, setSearchTerm] = useState('')
  const [sort, setSort] = useState<BreachSort | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0])

  const [pendingDelete, setPendingDelete] = useState<Breach | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  /** The button that opened the dialog; focus goes back to it on close */
  const openerRef = useRef<HTMLElement | null>(null)
  const filterRef = useRef<HTMLInputElement>(null)
  const requestRef = useRef<AbortController | null>(null)
  /** Where the rows came from: a tenant switch in another tab changes it */
  const targetRef = useRef<RequestTarget | null>(null)

  const load = useCallback(async () => {
    requestRef.current?.abort()
    const controller = new AbortController()
    requestRef.current = controller
    const target = captureTarget()
    try {
      const rows = await listBreaches(controller.signal)
      if (controller.signal.aborted) return
      targetRef.current = target
      setBreaches(rows)
      setStatus('loaded')
    } catch (err) {
      if (controller.signal.aborted) return
      console.error('Failed to fetch breaches', err)
      setStatus('failed')
    }
  }, [])

  useEffect(() => {
    void load()
    return () => requestRef.current?.abort()
  }, [load])

  const labels: BreachLabels = {
    frequency: breach => text.count(breach.breachFrequency),
    frequencyType: breach => text.frequencyType(breach.breachFrequencyType),
    calculationType: breach =>
      text.calculationType(breach.breachAmountCalculationType),
    amount: breach => text.amount(breach.breachAmount),
  }
  const filtered = sortBreaches(
    filterBreaches(breaches, searchTerm, labels),
    sort,
    labels
  )
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  // Deleting the last row of the last page leaves the page number behind
  const currentPage = Math.min(page, totalPages)
  const shown = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  )

  const confirmDelete = async () => {
    if (!pendingDelete) return
    // The same id can be another breach in the other tenant
    if (!targetRef.current || !isCurrentTarget(targetRef.current)) {
      setDeleteError(t('breachConfigurations.tenantChanged'))
      setPendingDelete(null)
      return
    }
    setDeleting(true)
    try {
      await deleteBreach(pendingDelete.id)
      // Its Delete button goes with the row, so focus moves to the filter
      openerRef.current = null
      setBreaches(rows => rows.filter(row => row.id !== pendingDelete.id))
      void load()
    } catch (err) {
      console.error('Failed to delete breach', err)
      setDeleteError(
        breachConflict(err) === 'linked'
          ? t('breachConfigurations.delete.inUse', {
              name: pendingDelete.name,
            })
          : (datatableErrorMessage(err) ??
              t('breachConfigurations.delete.failed'))
      )
    } finally {
      setPendingDelete(null)
      setDeleting(false)
    }
  }

  const sortableHead = (column: BreachColumn) => {
    const active = sort?.column === column
    const Icon = !active ? ArrowUpDown : sort.ascending ? ArrowUp : ArrowDown
    return (
      <TableHead
        key={column}
        className="px-6 py-4"
        aria-sort={
          !active ? 'none' : sort.ascending ? 'ascending' : 'descending'
        }
      >
        <button
          type="button"
          onClick={() =>
            setSort({ column, ascending: active ? !sort.ascending : true })
          }
          className="inline-flex items-center gap-1 cursor-pointer"
        >
          {t(`breachConfigurations.fields.${column}`)}
          <Icon className={`h-3.5 w-3.5 ${active ? '' : 'opacity-40'}`} />
        </button>
      </TableHead>
    )
  }

  const canDelete = can('DELETE_WORKINGCAPITALBREACH')

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        showTitle
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/products' },
          { label: t('breachConfigurations.title'), current: true },
        ]}
      />

      {can('CREATE_WORKINGCAPITALBREACH') && (
        <div className="mb-6">
          <Button
            asChild
            className="bg-[#1074b9] hover:bg-[#1074c9] px-6 py-3 text-base text-white"
          >
            <Link to={`${PATH}/create`}>
              <Plus /> {t('breachConfigurations.create')}
            </Link>
          </Button>
        </div>
      )}

      <div className="flex flex-wrap justify-between items-center gap-6 mb-6">
        <Input
          ref={filterRef}
          aria-label={tc('actions.filter')}
          placeholder={tc('actions.filter')}
          value={searchTerm}
          onChange={e => {
            setSearchTerm(e.target.value)
            setPage(1)
          }}
          className="max-w-sm h-11 text-base"
        />
        <div className="flex items-center gap-2">
          <Select
            value={pageSize.toString()}
            onValueChange={value => {
              setPageSize(Number(value))
              setPage(1)
            }}
          >
            <SelectTrigger
              aria-label={t('breachConfigurations.list.pageSize')}
              className="w-[140px] h-11 text-base"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZES.map(size => (
                <SelectItem key={size} value={size.toString()}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage === 1}
            onClick={() => setPage(currentPage - 1)}
          >
            {tc('actions.prev')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage === totalPages}
            onClick={() => setPage(currentPage + 1)}
          >
            {tc('actions.next')}
          </Button>
        </div>
      </div>

      {deleteError && (
        <p role="alert" className="mb-4 text-sm text-red-600">
          {deleteError}
        </p>
      )}
      {status === 'failed' && (
        <p role="alert" className="mb-4 text-sm text-red-600">
          {t('breachConfigurations.list.loadFailed')}
        </p>
      )}

      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm">
        <Table>
          <TableCaption className="text-sm text-gray-500 dark:text-gray-400 pt-6 pb-2">
            {status === 'loading'
              ? tc('status.loading')
              : status === 'loaded' && filtered.length === 0
                ? tc('status.noResults')
                : t('breachConfigurations.list.showing', {
                    shown: shown.length,
                    total: filtered.length,
                    page: currentPage,
                    pages: totalPages,
                  })}
          </TableCaption>
          <TableHeader>
            <TableRow className="text-base">
              {BREACH_COLUMNS.map(sortableHead)}
              {canDelete && (
                <TableHead className="px-6 py-4">
                  {t('breachConfigurations.fields.actions')}
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map(breach => (
              <TableRow
                key={breach.id}
                onClick={() => navigate(`${PATH}/${breach.id}`)}
                className="cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors text-base"
              >
                <TableCell className="px-6 py-4">{breach.id}</TableCell>
                <TableCell className="px-6 py-4 font-medium whitespace-normal break-words">
                  {/* The row's own click would open the page a second time */}
                  <Link
                    to={`${PATH}/${breach.id}`}
                    onClick={e => e.stopPropagation()}
                  >
                    {breach.name}
                  </Link>
                </TableCell>
                <TableCell className="px-6 py-4">
                  {labels.frequency(breach)} {labels.frequencyType(breach)}
                </TableCell>
                <TableCell className="px-6 py-4">
                  {labels.calculationType(breach)}
                </TableCell>
                <TableCell className="px-6 py-4">
                  {labels.amount(breach)}
                </TableCell>
                {canDelete && (
                  <TableCell className="px-6 py-4">
                    <Button
                      type="button"
                      size="sm"
                      className="bg-red-600 hover:bg-red-700 text-white"
                      aria-label={t('breachConfigurations.delete.button', {
                        name: breach.name,
                      })}
                      onClick={e => {
                        e.stopPropagation()
                        openerRef.current = e.currentTarget
                        setDeleteError(null)
                        setPendingDelete(breach)
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={open => {
          if (!open && !deleting) setPendingDelete(null)
        }}
      >
        <AlertDialogContent
          onCloseAutoFocus={e => {
            // Opened from code, so Radix has no trigger to give focus back to
            e.preventDefault()
            const opener = openerRef.current
            ;(opener?.isConnected ? opener : filterRef.current)?.focus()
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('breachConfigurations.delete.title')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('breachConfigurations.delete.confirm', {
                name: pendingDelete?.name ?? '',
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>
              {tc('actions.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={e => {
                // Keeps the dialog open until the request finishes
                e.preventDefault()
                void confirmDelete()
              }}
            >
              {tc('actions.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default BreachConfigurations
