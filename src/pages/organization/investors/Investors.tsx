/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { Fragment, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronRight, Info, Search } from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
  ExternalAssetOwnersApi,
  type ExternalTransferData,
  type PageExternalTransferData,
} from '@/fineract-api'
import { formatDate } from '@/lib/date-utils'
import fineract from '@/lib/axios'
import { getSessionConfiguration } from '@/lib/fineract-openapi'
import { getAuthSession, type AuthSession } from '@/lib/http-client'
import { useAuthSession } from '@/hooks/use-auth-session'

import {
  buildSearchRequest,
  emptyFilters,
  MAX_DATE,
  PAGE_SIZES,
  validateFilters,
  type InvalidRange,
  type InvestorFilters,
} from './search'

/** Page-local key so rows never collide even when IDs are missing or match. */
const rowKey = (row: ExternalTransferData, index: number) =>
  `${index}:${row.transferId ?? row.transferExternalId ?? ''}`

/** Columns of the results table, for the opened amounts row to span. */
const COLUMN_COUNT = 9

/**
 * Organization > Investors: search the external asset owner transfers by
 * external ID and by effective and settlement date (POST
 * /external-asset-owners/search), as in the Angular web app. The first page
 * loads on entry. The filters being edited are kept apart from the filters
 * that were submitted, so paging repeats the submitted search.
 */
const InvestorsView = ({ session }: { session: AuthSession }) => {
  const { t, i18n } = useTranslation(['organization', 'common'])
  const [filters, setFilters] = useState<InvestorFilters>(emptyFilters)
  const [applied, setApplied] = useState<InvestorFilters>(emptyFilters)
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0])
  const [attempt, setAttempt] = useState(0)
  const [data, setData] = useState<PageExternalTransferData>({})
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [expanded, setExpanded] = useState<string[]>([])
  const [formErrors, setFormErrors] = useState<InvalidRange[]>([])

  const sessionId = session.id
  const externalAssetOwnersApi = useMemo(
    () =>
      new ExternalAssetOwnersApi(
        getSessionConfiguration(session),
        undefined,
        fineract
      ),
    [session]
  )

  const isSessionCurrent = () => getAuthSession()?.id === sessionId

  useEffect(() => {
    // Ignore a response that arrives after the search, page or session changed
    let ignore = false
    const controller = new AbortController()
    const current = () => getAuthSession()?.id === sessionId
    const search = async () => {
      if (!current()) return
      setLoading(true)
      setFailed(false)
      try {
        const res = await externalAssetOwnersApi.searchInvestorData(
          {
            page,
            size: pageSize,
            request: buildSearchRequest(applied),
          },
          { signal: controller.signal, timeout: 15000 }
        )
        if (ignore || !current()) return
        setData(res.data ?? {})
        setExpanded([])
      } catch {
        if (ignore || !current()) return
        setData({})
        setExpanded([])
        setFailed(true)
      } finally {
        if (!ignore && current()) setLoading(false)
      }
    }
    search()
    return () => {
      ignore = true
      controller.abort()
    }
  }, [externalAssetOwnersApi, sessionId, applied, page, pageSize, attempt])

  const rows = data.content ?? []
  const total = data.totalElements ?? 0
  const effectivePageSize = data.size && data.size > 0 ? data.size : pageSize
  const pageSizes = PAGE_SIZES.includes(effectivePageSize)
    ? PAGE_SIZES
    : [...PAGE_SIZES, effectivePageSize].sort((a, b) => a - b)
  const pages = Math.max(
    1,
    data.totalPages ?? Math.ceil(total / effectivePageSize)
  )
  const number = useMemo(
    () =>
      new Intl.NumberFormat(i18n.resolvedLanguage || i18n.language, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
    [i18n.resolvedLanguage, i18n.language]
  )

  const money = (value?: number) =>
    value === undefined ? '—' : number.format(value)

  const toggleDetails = (key: string) =>
    setExpanded(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    )

  const handleChange = (field: keyof InvestorFilters, value: string) => {
    if (field.startsWith('effective')) {
      setFormErrors(errors => errors.filter(error => error !== 'effective'))
    }
    if (field.startsWith('settlement')) {
      setFormErrors(errors => errors.filter(error => error !== 'settlement'))
    }
    setFilters(prev => ({ ...prev, [field]: value }))
  }

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (!isSessionCurrent()) return
    const invalid = validateFilters(filters)
    setFormErrors(invalid)
    if (invalid.length > 0) return
    setPage(0)
    // The old total would keep Next enabled while the new search loads
    setData({})
    // A new object, so submitting the same filters again searches again
    setApplied({ ...filters })
  }

  const onPageSizeChange = (value: string) => {
    const nextSize = Number(value)
    if (!isSessionCurrent() || nextSize === pageSize) return
    setPage(0)
    // Clear the previous size's page count so Next cannot jump past the end.
    setData({})
    setPageSize(nextSize)
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        showTitle
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('title'), href: '/organization' },
          { label: t('investors'), current: true },
        ]}
      />

      <div className="bg-white dark:bg-zinc-900 rounded-md border shadow p-5">
        <form onSubmit={onSearch} className="p-6">
          {/* Filters grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-6">
            <div className="flex flex-col justify-end gap-2">
              <Label htmlFor="investor-text">
                {t('investorSearch.externalId')}
              </Label>
              <Input
                id="investor-text"
                value={filters.text}
                onChange={e => handleChange('text', e.target.value)}
                placeholder={t('investorSearch.externalIdPlaceholder')}
              />
            </div>

            <div className="flex flex-col justify-end gap-2">
              <Label htmlFor="investor-effective-from">
                {t('investorSearch.effectiveDateFrom')}
              </Label>
              <Input
                id="investor-effective-from"
                type="date"
                max={MAX_DATE}
                aria-invalid={formErrors.includes('effective') || undefined}
                aria-describedby={
                  formErrors.includes('effective')
                    ? 'investor-form-error'
                    : undefined
                }
                value={filters.effectiveFrom}
                onChange={e => handleChange('effectiveFrom', e.target.value)}
              />
            </div>

            <div className="flex flex-col justify-end gap-2">
              <Label htmlFor="investor-effective-to">
                {t('investorSearch.effectiveDateTo')}
              </Label>
              <Input
                id="investor-effective-to"
                type="date"
                max={MAX_DATE}
                aria-invalid={formErrors.includes('effective') || undefined}
                aria-describedby={
                  formErrors.includes('effective')
                    ? 'investor-form-error'
                    : undefined
                }
                value={filters.effectiveTo}
                onChange={e => handleChange('effectiveTo', e.target.value)}
              />
            </div>

            <div className="flex flex-col justify-end gap-2">
              <Label htmlFor="investor-settlement-from">
                {t('investorSearch.settlementDateFrom')}
              </Label>
              <Input
                id="investor-settlement-from"
                type="date"
                max={MAX_DATE}
                aria-invalid={formErrors.includes('settlement') || undefined}
                aria-describedby={
                  formErrors.includes('settlement')
                    ? 'investor-form-error'
                    : undefined
                }
                value={filters.settlementFrom}
                onChange={e => handleChange('settlementFrom', e.target.value)}
              />
            </div>

            <div className="flex flex-col justify-end gap-2 md:col-span-2 lg:col-span-4">
              <Label htmlFor="investor-settlement-to">
                {t('investorSearch.settlementDateTo')}
              </Label>
              <Input
                id="investor-settlement-to"
                type="date"
                max={MAX_DATE}
                aria-invalid={formErrors.includes('settlement') || undefined}
                aria-describedby={
                  formErrors.includes('settlement')
                    ? 'investor-form-error'
                    : undefined
                }
                className="md:max-w-sm"
                value={filters.settlementTo}
                onChange={e => handleChange('settlementTo', e.target.value)}
              />
            </div>
          </div>

          {formErrors.length > 0 && (
            <div
              id="investor-form-error"
              role="alert"
              className="mt-6 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
            >
              {formErrors.map(range => (
                <p key={range}>
                  {range === 'effective'
                    ? t('investorSearch.invalidEffectiveRange')
                    : t('investorSearch.invalidSettlementRange')}
                </p>
              ))}
            </div>
          )}

          <div className="flex justify-center mt-8">
            <Button
              type="submit"
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white px-6"
              disabled={loading}
            >
              <Search className="mr-2 h-4 w-4" />
              {t('common:actions.search')}
            </Button>
          </div>
        </form>

        {/* Results */}
        <div className="px-6 pb-6">
          {failed ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-4 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
            >
              <span>{t('investorSearch.loadFailed')}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (isSessionCurrent()) setAttempt(n => n + 1)
                }}
              >
                {t('investorSearch.retry')}
              </Button>
            </div>
          ) : loading ? (
            <div role="status" className="py-6 text-center">
              {t('common:status.loading')}
            </div>
          ) : rows.length === 0 ? (
            <div
              role="status"
              className="rounded-md border border-blue-100 bg-blue-50 px-4 py-4 text-blue-800 flex items-center gap-2"
            >
              <Info className="h-5 w-5" />
              <span>{t('common:status.noDataFound')}</span>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableCaption className="pb-2 pt-6 text-sm text-gray-500 dark:text-gray-400">
                  {t('investorSearch.summary', {
                    count: total,
                    page: page + 1,
                    pages,
                  })}
                </TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-14 pl-4 pr-0">
                      <span className="sr-only">
                        {t('investorSearch.details')}
                      </span>
                    </TableHead>
                    <TableHead className="whitespace-normal px-4 py-4">
                      {t('common:fields.status')}
                    </TableHead>
                    <TableHead className="whitespace-normal px-4 py-4">
                      {t('investorSearch.transferExternalId')}
                    </TableHead>
                    <TableHead className="whitespace-normal px-4 py-4">
                      {t('investorSearch.ownerExternalId')}
                    </TableHead>
                    <TableHead className="whitespace-normal px-4 py-4">
                      {t('investorSearch.loan')}
                    </TableHead>
                    <TableHead className="whitespace-normal px-4 py-4">
                      {t('investorSearch.settlementDate')}
                    </TableHead>
                    <TableHead className="whitespace-normal px-4 py-4">
                      {t('investorSearch.effectiveFrom')}
                    </TableHead>
                    <TableHead className="whitespace-normal px-4 py-4">
                      {t('investorSearch.purchasePriceRatio')}
                    </TableHead>
                    <TableHead className="whitespace-normal px-4 py-4 text-right">
                      {t('investorSearch.outstanding')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row, index) => {
                    const key = rowKey(row, index)
                    const detailsId = `investor-details-${index}`
                    const details = row.details
                    const open = details !== undefined && expanded.includes(key)
                    const amounts: [string, number | undefined][] = details
                      ? [
                          [
                            t('investorSearch.principalOutstanding'),
                            details.totalPrincipalOutstanding,
                          ],
                          [
                            t('investorSearch.interestOutstanding'),
                            details.totalInterestOutstanding,
                          ],
                          [
                            t('investorSearch.feesOutstanding'),
                            details.totalFeeChargesOutstanding,
                          ],
                          [
                            t('investorSearch.penaltiesOutstanding'),
                            details.totalPenaltyChargesOutstanding,
                          ],
                          [
                            t('investorSearch.outstanding'),
                            details.totalOutstanding,
                          ],
                          [t('investorSearch.overpaid'), details.totalOverpaid],
                        ]
                      : []
                    return (
                      <Fragment key={key}>
                        <TableRow>
                          <TableCell className="w-14 pl-4 pr-0 py-4">
                            {details && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-expanded={open}
                                aria-controls={open ? detailsId : undefined}
                                aria-label={t('investorSearch.detailsFor', {
                                  id: row.transferExternalId ?? row.transferId,
                                })}
                                onClick={() => toggleDetails(key)}
                              >
                                {open ? (
                                  <ChevronDown className="h-4 w-4" />
                                ) : (
                                  <ChevronRight className="h-4 w-4" />
                                )}
                              </Button>
                            )}
                          </TableCell>
                          <TableCell className="px-4 py-4">
                            {row.status}
                          </TableCell>
                          <TableCell className="whitespace-normal break-all px-4 py-4">
                            {row.transferExternalId}
                          </TableCell>
                          <TableCell className="whitespace-normal break-all px-4 py-4">
                            {row.owner?.externalId}
                          </TableCell>
                          <TableCell className="px-4 py-4">
                            <div>{row.loan?.loanId}</div>
                            <div className="whitespace-normal break-all text-xs text-muted-foreground">
                              {row.loan?.externalId}
                            </div>
                          </TableCell>
                          <TableCell className="px-4 py-4">
                            {formatDate(row.settlementDate)}
                          </TableCell>
                          <TableCell className="px-4 py-4">
                            {formatDate(row.effectiveFrom)}
                          </TableCell>
                          <TableCell className="px-4 py-4">
                            {row.purchasePriceRatio}
                          </TableCell>
                          <TableCell className="px-4 py-4 text-right">
                            {money(details?.totalOutstanding)}
                          </TableCell>
                        </TableRow>
                        {open && details && (
                          <TableRow
                            id={detailsId}
                            className="bg-muted/30 hover:bg-muted/30"
                          >
                            <TableCell
                              colSpan={COLUMN_COUNT}
                              className="px-4 py-4"
                            >
                              <dl className="grid grid-cols-1 gap-x-8 gap-y-2 md:grid-cols-3">
                                {amounts.map(([label, value]) => (
                                  <div
                                    key={label}
                                    className="flex justify-between gap-4"
                                  >
                                    <dt className="font-medium">{label}</dt>
                                    <dd>{money(value)}</dd>
                                  </div>
                                ))}
                              </dl>
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {!failed && total > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-end gap-4 text-sm">
              <AppSelect
                selectLabel={t('common:pagination.rowsPerPage')}
                selectPlaceholder={String(effectivePageSize)}
                selectValue={String(effectivePageSize)}
                selectOnChange={onPageSizeChange}
                selectClassname="w-32"
                selectOptions={pageSizes.map(size => ({
                  id: String(size),
                  name: String(size),
                }))}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page === 0}
                onClick={() => {
                  if (isSessionCurrent()) setPage(page - 1)
                }}
              >
                {t('common:actions.previous')}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page + 1 >= pages}
                onClick={() => {
                  if (isSessionCurrent()) setPage(page + 1)
                }}
              >
                {t('common:actions.next')}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

const Investors = () => {
  const session = useAuthSession()
  if (!session) return null
  return <InvestorsView key={session.id} session={session} />
}

export default Investors
