/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'

import { Button } from '@/components/ui/button'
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
import type { AdHocSearchQueryData } from '@/fineract-api'

const COLUMNS = [
  'officeName',
  'loanProductName',
  'count',
  'loanOutStanding',
  'percentage',
] as const

type Column = (typeof COLUMNS)[number]

const PAGE_SIZES = [10, 25, 50, 100]

interface FundMappingSummaryProps {
  rows: AdHocSearchQueryData[]
  /** Goes back to the search form, which still holds the parameters used */
  onParameters: () => void
}

/**
 * Result of a fund mapping search: one row per office and loan product, with
 * the number of loans and what is still outstanding on them.
 */
const FundMappingSummary = ({
  rows,
  onParameters,
}: FundMappingSummaryProps) => {
  const { t, i18n } = useTranslation(['organization', 'common'])
  const [sortColumn, setSortColumn] = useState<Column | null>(null)
  const [sortAsc, setSortAsc] = useState(true)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0])

  const sorted = useMemo(() => {
    if (!sortColumn) return rows
    const compare = (a: AdHocSearchQueryData, b: AdHocSearchQueryData) => {
      const [x, y] = [a[sortColumn], b[sortColumn]]
      return typeof x === 'number' || typeof y === 'number'
        ? Number(x ?? 0) - Number(y ?? 0)
        : String(x ?? '').localeCompare(String(y ?? ''), i18n.language)
    }
    return [...rows].sort((a, b) => (sortAsc ? compare(a, b) : compare(b, a)))
  }, [rows, sortColumn, sortAsc, i18n.language])

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const visible = sorted.slice((page - 1) * pageSize, page * pageSize)

  const decimals = new Intl.NumberFormat(i18n.language, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

  const setSort = (column: Column) => {
    setSortAsc(column === sortColumn ? !sortAsc : true)
    setSortColumn(column)
    setPage(1)
  }

  const sortableHead = (column: Column) => {
    const active = column === sortColumn
    const Icon = !active ? ArrowUpDown : sortAsc ? ArrowUp : ArrowDown
    const numeric = column !== 'officeName' && column !== 'loanProductName'
    return (
      <TableHead
        key={column}
        className={numeric ? 'text-right' : undefined}
        aria-sort={!active ? 'none' : sortAsc ? 'ascending' : 'descending'}
      >
        <button
          type="button"
          className="inline-flex items-center gap-1 cursor-pointer"
          onClick={() => setSort(column)}
        >
          {t(`fundMapping.columns.${column}`)}
          <Icon className={`h-3.5 w-3.5 ${active ? '' : 'opacity-40'}`} />
        </button>
      </TableHead>
    )
  }

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-md border shadow">
      <div className="flex flex-wrap items-center justify-between gap-4 p-4">
        <Button
          type="button"
          className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
          onClick={onParameters}
        >
          {t('fundMapping.parameters')}
        </Button>
        <div className="flex items-center gap-2">
          <Select
            value={pageSize.toString()}
            onValueChange={value => {
              setPageSize(Number(value))
              setPage(1)
            }}
          >
            <SelectTrigger
              className="w-[90px]"
              aria-label={t('common:pagination.itemsPerPage')}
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
            type="button"
            variant="outline"
            size="sm"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            {t('common:actions.prev')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page === totalPages}
            onClick={() => setPage(page + 1)}
          >
            {t('common:actions.next')}
          </Button>
        </div>
      </div>

      <Table>
        <TableCaption className="pb-4">
          {t('common:pagination.showing', {
            current: visible.length,
            total: sorted.length,
            page,
            pages: totalPages,
          })}
        </TableCaption>
        <TableHeader>
          <TableRow>{COLUMNS.map(sortableHead)}</TableRow>
        </TableHeader>
        <TableBody>
          {visible.length === 0 ? (
            <TableRow>
              <TableCell colSpan={COLUMNS.length} className="text-center py-6">
                {t('fundMapping.empty')}
              </TableCell>
            </TableRow>
          ) : (
            visible.map(row => (
              <TableRow key={`${row.officeName}-${row.loanProductName}`}>
                <TableCell>{row.officeName}</TableCell>
                <TableCell>{row.loanProductName}</TableCell>
                <TableCell className="text-right">{row.count}</TableCell>
                <TableCell className="text-right">
                  {decimals.format(row.loanOutStanding ?? 0)}
                </TableCell>
                <TableCell className="text-right">
                  {decimals.format(row.percentage ?? 0)}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  )
}

export default FundMappingSummary
