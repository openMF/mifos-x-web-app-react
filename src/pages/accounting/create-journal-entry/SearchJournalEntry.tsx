/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'

import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import AppSelect from '@/components/custom/select/AppSelect'
import {
  GeneralLedgerAccountApi,
  JournalEntriesApi,
  OfficesApi,
  type GetGLAccountsResponse,
  type GetOfficesResponse,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'

const officeApi = new OfficesApi(getConfiguration())
const glApi = new GeneralLedgerAccountApi(getConfiguration())
const journalEntryApi = new JournalEntriesApi(getConfiguration())

type Row = {
  id: number | string
  office: string
  transactionId: string
  transactionDate: string
  type: string
  debit: number | null
  credit: number | null
  createdBy: string
  submittedOn: string
  accountCode: string
  accountName: string
  currency: string
  currencyPrecision?: number
}

const getOptionValue = (value: unknown): string => {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object' && 'value' in value) {
    return typeof value.value === 'string' ? value.value : ''
  }
  return ''
}

const formatAmount = (amount: number | null, precision = 2): string =>
  amount === null
    ? '-'
    : amount.toLocaleString('en-US', {
        minimumFractionDigits: precision,
        maximumFractionDigits: precision,
      })

/** Value AppSelect uses for "no filter" (Radix Select rejects '') */
const ANY = 'any'
const MANUAL = 'manual'

const emptyFilters = {
  officeId: ANY,
  glAccountId: ANY,
  entryType: ANY,
  transactionId: '',
  transactionDateFrom: '',
  transactionDateTo: '',
  submittedFrom: '',
  submittedTo: '',
}

type Filters = typeof emptyFilters

/** The filters that are typed in, not picked from a list */
type InputFilter = Exclude<
  keyof Filters,
  'officeId' | 'glAccountId' | 'entryType'
>

const toId = (value: string) => (value === ANY ? undefined : Number(value))

/** One journal entry from Fineract in the shape the table shows */
const toRow = (r: Record<string, unknown>): Row => {
  const amount = r.amount == null ? null : Number(r.amount)
  const entryType = getOptionValue(r.entryType).toUpperCase()

  return {
    id: (r.id ?? r.entryId ?? r.transactionId ?? '') as number | string,
    office: (r.officeName ??
      (r.office as Record<string, unknown> | undefined)?.name ??
      '') as string,
    transactionId: (r.transactionId ?? '') as string,
    transactionDate:
      // Fineract often returns dates as arrays [yyyy, mm, dd]
      Array.isArray(r.transactionDate) && r.transactionDate.length >= 3
        ? new Date(
            r.transactionDate[0] as number,
            ((r.transactionDate[1] as number) ?? 1) - 1,
            r.transactionDate[2] as number
          ).toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'long',
            year: 'numeric',
          })
        : ((r.transactionDate ?? '') as string),
    type:
      getOptionValue(r.glAccountType) ||
      getOptionValue(r.type) ||
      (typeof r.type === 'string' ? r.type : ''),
    debit:
      entryType === 'DEBIT' && amount !== null && Number.isFinite(amount)
        ? amount
        : null,
    credit:
      entryType === 'CREDIT' && amount !== null && Number.isFinite(amount)
        ? amount
        : null,
    createdBy: (r.createdByUserName ?? r.createdBy ?? '') as string,
    submittedOn:
      Array.isArray(r.submittedOnDate) && r.submittedOnDate.length >= 3
        ? new Date(
            r.submittedOnDate[0] as number,
            ((r.submittedOnDate[1] as number) ?? 1) - 1,
            r.submittedOnDate[2] as number
          ).toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'long',
            year: 'numeric',
          })
        : ((r.submittedOnDate ?? '') as string),
    accountCode: (r.accountCode ?? r.glAccountCode ?? r.glCode ?? '') as string,
    accountName: (r.accountName ?? r.glAccountName ?? '') as string,
    currency: (r.currencyCode ??
      (r.currency as Record<string, unknown> | undefined)?.code ??
      '') as string,
    currencyPrecision: (r.currency as Record<string, unknown> | undefined)
      ?.decimalPlaces as number | undefined,
  }
}

/** One page of the entries that match the filters, newest first */
const fetchEntries = (filters: Filters, page: number, itemsPerPage: number) => {
  // Fineract finds nothing when it gets the submitted start date alone
  const submittedTo =
    filters.submittedTo || (filters.submittedFrom ? '9999-12-31' : '')

  // The generated client reads each date from an object, by parameter name
  return journalEntryApi.retrieveAll1(
    toId(filters.officeId),
    toId(filters.glAccountId),
    // Fineract ignores false, so there is no filter for system entries
    filters.entryType === MANUAL ? true : undefined,
    filters.transactionDateFrom
      ? { fromDate: filters.transactionDateFrom }
      : undefined,
    filters.transactionDateTo
      ? { toDate: filters.transactionDateTo }
      : undefined,
    filters.submittedFrom
      ? { submittedOnDateFrom: filters.submittedFrom }
      : undefined,
    submittedTo ? { submittedOnDateTo: submittedTo } : undefined,
    filters.transactionId.trim() || undefined,
    undefined, // entityType
    (page - 1) * itemsPerPage,
    itemsPerPage,
    'id',
    'DESC',
    'en',
    'yyyy-MM-dd'
  )
}

const SearchJournalEntry = () => {
  const { t } = useTranslation(['accounting', 'common'])
  const navigate = useNavigate()

  const [offices, setOffices] = useState<GetOfficesResponse[]>([])
  const [glAccounts, setGlAccounts] = useState<GetGLAccountsResponse[]>([])

  const [filters, setFilters] = useState<Filters>(emptyFilters)
  // The search the table shows, so paging keeps it after the form changes
  const [applied, setApplied] = useState<Filters>(emptyFilters)
  const [page, setPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)

  const [entries, setEntries] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<'loadFailed' | 'invalidDateRange' | null>(
    null
  )

  useEffect(() => {
    officeApi
      .retrieveOffices()
      .then(res => setOffices(res.data ?? []))
      .catch(err => console.error('Failed to fetch offices', err))
    // Detail accounts only, as no entry is booked on a header. Disabled ones
    // are included, because their old entries are still in the ledger.
    glApi
      .retrieveAllAccounts(undefined, undefined, 1)
      .then(res => setGlAccounts(res.data ?? []))
      .catch(err => console.error('Failed to fetch GL accounts', err))
  }, [])

  useEffect(() => {
    // Ignore a reply that arrives after the filters or the page changed
    let ignore = false
    const loadPage = async () => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetchEntries(applied, page, itemsPerPage)
        if (ignore) return
        // The generated client types the list as a single transaction
        const data = res.data as {
          pageItems?: Record<string, unknown>[]
          totalFilteredRecords?: number
        }
        setEntries((data.pageItems ?? []).map(toRow))
        setTotal(data.totalFilteredRecords ?? 0)
      } catch (err) {
        if (ignore) return
        console.error('Failed to fetch journal entries', err)
        setEntries([])
        setTotal(0)
        setError('loadFailed')
      } finally {
        if (!ignore) setLoading(false)
      }
    }
    loadPage()
    return () => {
      ignore = true
    }
  }, [applied, page, itemsPerPage])

  const totalPages = Math.max(1, Math.ceil(total / itemsPerPage))

  const setFilter = (field: keyof Filters, value: string) =>
    setFilters(prev => ({ ...prev, [field]: value }))

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const isReversed = (from: string, to: string) => from && to && from > to
    if (
      isReversed(filters.transactionDateFrom, filters.transactionDateTo) ||
      isReversed(filters.submittedFrom, filters.submittedTo)
    ) {
      setError('invalidDateRange')
      return
    }
    setPage(1)
    // A copy, so that searching again with the same filters reads again
    setApplied({ ...filters })
  }

  const handleReset = () => {
    setFilters(emptyFilters)
    setPage(1)
    setApplied({ ...emptyFilters })
  }

  const handleItemsPerPageChange = (value: string) => {
    setItemsPerPage(parseInt(value, 10))
    setPage(1)
  }

  const textFilter = (
    field: InputFilter,
    inputType: 'text' | 'date',
    placeholder?: string
  ) => (
    <div className="w-full space-y-2">
      <Label htmlFor={`journal-${field}`}>
        {t(`journalEntrySearch.${field}`)}
      </Label>
      <Input
        id={`journal-${field}`}
        type={inputType}
        placeholder={placeholder}
        value={filters[field]}
        onChange={e => setFilter(field, e.target.value)}
      />
    </div>
  )

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        showTitle
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('title'), href: '/accounting' },
          { label: t('common:activities.journalEntries'), current: true },
        ]}
      />

      <div className="flex justify-between items-center mb-6">
        <Button
          className="bg-[#1074b9] hover:bg-[#1074c9] px-6 py-3 text-base text-white"
          onClick={() => navigate('/accounting/journal-entries/create')}
        >
          <Plus className="mr-2" /> Create Journal Entry
        </Button>
      </div>

      <form
        className="bg-white dark:bg-zinc-900 rounded-md border p-6 shadow mb-6 space-y-4"
        onSubmit={handleSearch}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <AppSelect
            selectLabel={t('journalEntrySearch.office')}
            selectPlaceholder={t('journalEntrySearch.allOffices')}
            selectValue={filters.officeId}
            selectOnChange={value => setFilter('officeId', value)}
            selectClassname="w-full space-y-2"
            selectOptions={[
              { id: ANY, name: t('journalEntrySearch.allOffices') },
              ...offices
                .filter(office => office.id !== undefined)
                .map(office => ({ id: office.id!, name: office.name ?? '' })),
            ]}
          />
          <AppSelect
            selectLabel={t('journalEntrySearch.glAccount')}
            selectPlaceholder={t('journalEntrySearch.allAccounts')}
            selectValue={filters.glAccountId}
            selectOnChange={value => setFilter('glAccountId', value)}
            selectClassname="w-full space-y-2"
            selectOptions={[
              { id: ANY, name: t('journalEntrySearch.allAccounts') },
              ...glAccounts
                .filter(account => account.id !== undefined)
                .map(account => ({
                  id: account.id!,
                  name: `${account.name} (${account.glCode})`,
                })),
            ]}
          />
          <AppSelect
            selectLabel={t('journalEntrySearch.entryType')}
            selectPlaceholder={t('journalEntrySearch.allEntries')}
            selectValue={filters.entryType}
            selectOnChange={value => setFilter('entryType', value)}
            selectClassname="w-full space-y-2"
            selectOptions={[
              { id: ANY, name: t('journalEntrySearch.allEntries') },
              { id: MANUAL, name: t('journalEntrySearch.manualEntries') },
            ]}
          />
          {textFilter(
            'transactionId',
            'text',
            t('journalEntrySearch.transactionIdPlaceholder')
          )}
          {textFilter('transactionDateFrom', 'date')}
          {textFilter('transactionDateTo', 'date')}
          {textFilter('submittedFrom', 'date')}
          {textFilter('submittedTo', 'date')}
        </div>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={handleReset}>
            {t('journalEntrySearch.reset')}
          </Button>
          <Button
            type="submit"
            className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
          >
            {t('common:actions.search')}
          </Button>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-300 bg-red-50 px-4 py-2 mb-4 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {t(`journalEntrySearch.${error}`)}
        </div>
      )}

      <div className="flex justify-end items-center mb-6">
        <div className="flex items-center gap-2">
          <Select
            value={itemsPerPage.toString()}
            onValueChange={handleItemsPerPageChange}
          >
            <SelectTrigger
              aria-label={t('common:pagination.itemsPerPage')}
              className="w-[140px] h-11 text-base"
            >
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
            disabled={page === 1 || loading}
            onClick={() => setPage(page - 1)}
          >
            Prev
          </Button>

          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages || loading}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      </div>

      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm overflow-x-auto">
        <Table className="min-w-[1400px] w-full table-fixed">
          <TableCaption className="text-sm text-gray-500 dark:text-gray-400 pt-6 pb-2">
            {t('common:pagination.showing', {
              current: entries.length,
              total,
              page,
              pages: totalPages,
            })}
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[60px]">ID</TableHead>
              <TableHead className="w-[100px]">Office</TableHead>
              <TableHead className="w-[110px]">Transaction ID</TableHead>
              <TableHead className="w-[120px]">Transaction Date</TableHead>
              <TableHead className="w-[60px]">Type</TableHead>
              <TableHead className="w-[80px]">Created By</TableHead>
              <TableHead className="w-[160px]">Submitted On</TableHead>
              <TableHead className="w-[120px]">Account Code</TableHead>
              <TableHead className="w-[220px]">Account Name</TableHead>
              <TableHead className="w-[80px]">Currency</TableHead>
              <TableHead className="w-[140px] text-right">Debit</TableHead>
              <TableHead className="w-[140px] text-right">Credit</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading || entries.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={12}
                  className="text-center text-gray-500 py-6"
                >
                  {loading
                    ? t('common:actions.loading')
                    : error !== 'loadFailed' && 'No journal entries found.'}
                </TableCell>
              </TableRow>
            ) : (
              entries.map(entry => (
                <TableRow
                  key={entry.id}
                  onClick={() =>
                    navigate(
                      `/accounting/journal-entries/transactions/view/${encodeURIComponent(entry.transactionId)}`
                    )
                  }
                  className="hover:bg-muted cursor-pointer"
                >
                  <TableCell className="whitespace-pre-wrap break-words">
                    {entry.id}
                  </TableCell>
                  <TableCell className="whitespace-normal break-words">
                    {entry.office}
                  </TableCell>
                  <TableCell className="whitespace-pre-wrap break-words">
                    {entry.transactionId}
                  </TableCell>
                  <TableCell className="whitespace-pre-wrap break-words">
                    {entry.transactionDate}
                  </TableCell>
                  <TableCell className="whitespace-pre-wrap break-words">
                    {entry.type}
                  </TableCell>
                  <TableCell className="whitespace-pre-wrap break-words">
                    {entry.createdBy}
                  </TableCell>
                  <TableCell className="whitespace-pre-wrap break-words">
                    {entry.submittedOn}
                  </TableCell>
                  <TableCell className="whitespace-pre-wrap break-words">
                    {entry.accountCode}
                  </TableCell>
                  <TableCell className="whitespace-pre-wrap break-words">
                    {entry.accountName}
                  </TableCell>
                  <TableCell className="whitespace-pre-wrap break-words">
                    {entry.currency}
                  </TableCell>
                  <TableCell className="text-right font-mono text-blue-700 dark:text-blue-400">
                    {formatAmount(entry.debit, entry.currencyPrecision)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-green-700 dark:text-green-400">
                    {formatAmount(entry.credit, entry.currencyPrecision)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

export default SearchJournalEntry
