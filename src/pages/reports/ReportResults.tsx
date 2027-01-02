/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download } from 'lucide-react'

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
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { RunReportsResponse } from '@/fineract-api'
import {
  buildCsv,
  downloadCsv,
  exportFileName,
} from '@/pages/loans/loans-list/export-csv'
import ReportChart from './ReportChart'
import { chartPoints, csvRows, formatCell, reportRows } from './run-report'

const PAGE_SIZES = [10, 25, 50, 100]
const DECIMALS = [0, 1, 2, 3, 4]

const NumberSelect = ({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: number
  options: number[]
  onChange: (value: number) => void
}) => (
  <div className="flex items-center gap-2 text-sm">
    <span>{label}</span>
    <Select value={String(value)} onValueChange={v => onChange(Number(v))}>
      <SelectTrigger className="w-20" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(option => (
          <SelectItem key={option} value={String(option)}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
)

/** What a report returned: a table, and a bar chart for chart reports */
const ReportResults = ({
  name,
  response,
  showChart,
}: {
  name: string
  response: RunReportsResponse
  showChart: boolean
}) => {
  const { t, i18n } = useTranslation('reports')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [decimals, setDecimals] = useState(2)

  const headers = response.columnHeaders ?? []
  const rows = reportRows(response)
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const first = (page - 1) * pageSize

  const isAmount = (i: number) => headers[i]?.columnDisplayType === 'DECIMAL'

  const exportCsv = () =>
    downloadCsv(
      exportFileName(new Date(), name),
      buildCsv(
        headers.map(h => h.columnName ?? ''),
        csvRows(response)
      )
    )

  return (
    <section aria-label={t('results')} className="mt-8 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">{t('results')}</h2>
        {rows.length > 0 && (
          <div className="flex flex-wrap items-center gap-4">
            {headers.some((_, i) => isAmount(i)) && (
              <NumberSelect
                label={t('decimals')}
                value={decimals}
                options={DECIMALS}
                onChange={setDecimals}
              />
            )}
            <Button variant="outline" onClick={exportCsv}>
              <Download /> {t('exportCsv')}
            </Button>
          </div>
        )}
      </div>

      {rows.length === 0 ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t('noData')}
        </p>
      ) : (
        <>
          {showChart && (
            <ReportChart
              name={name}
              valueLabel={t('value')}
              points={chartPoints(response)}
            />
          )}
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  {headers.map((header, i) => (
                    <TableHead
                      key={i}
                      className={isAmount(i) ? 'text-right' : undefined}
                    >
                      {header.columnName}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.slice(first, first + pageSize).map((row, r) => (
                  <TableRow key={first + r}>
                    {headers.map((header, i) => (
                      <TableCell
                        key={i}
                        className={
                          isAmount(i) ? 'text-right tabular-nums' : undefined
                        }
                      >
                        {formatCell(
                          row[i],
                          header.columnDisplayType,
                          decimals,
                          i18n.language
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-4 text-sm">
            <NumberSelect
              label={t('rowsPerPage')}
              value={pageSize}
              options={PAGE_SIZES}
              onChange={size => {
                setPageSize(size)
                setPage(1)
              }}
            />
            <span>
              {t('range', {
                from: first + 1,
                to: Math.min(first + pageSize, rows.length),
                total: rows.length,
              })}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              {t('previous')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page === pageCount}
              onClick={() => setPage(page + 1)}
            >
              {t('next')}
            </Button>
          </div>
        </>
      )}
    </section>
  )
}

export default ReportResults
