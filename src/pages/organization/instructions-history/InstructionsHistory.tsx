/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { AxiosError } from 'axios'
import { Search } from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatDate } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import { StandingInstructionsHistoryApi } from '@/fineract-api'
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

const api = new StandingInstructionsHistoryApi(getConfiguration())

// Fineract's AccountTransferType and PortfolioAccountType ids
const TRANSFER_TYPE_IDS = { 'account-transfer': 1, 'loan-repayment': 2 }
const ACCOUNT_TYPE_IDS = { 'loan-account': 1, 'savings-account': 2 }
const PAGE_SIZE = 10

interface HistoryRow {
  fromClient?: { id?: number; displayName?: string }
  fromAccount?: { id?: number; productName?: string }
  toClient?: { id?: number; displayName?: string }
  toAccount?: { id?: number; productName?: string }
  executionTime?: string | number[]
  amount?: number
  status?: string
  errorLog?: string
}

interface HistoryPage {
  pageItems?: HistoryRow[]
  totalFilteredRecords?: number
}

interface ApiErrorResponse {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

const nameWithId = (name?: string, id?: number) =>
  id == null ? '—' : `${name ?? ''} (${id})`

const InstructionsHistory = () => {
  const { t, i18n } = useTranslation(['organization', 'common'])
  const navigate = useNavigate()
  const today = new Date()
  const maximumDate = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-')
  const [form, setForm] = useState({
    clientName: '',
    clientId: '',
    transferType: 'account-transfer' as keyof typeof TRANSFER_TYPE_IDS,
    accountType: 'loan-account' as keyof typeof ACCOUNT_TYPE_IDS,
    fromAccountId: '',
    fromDate: '',
    toDate: '',
  })
  // The search the table shows, so paging keeps it after the form changes
  const [query, setQuery] = useState<typeof form | null>(null)
  const [results, setResults] = useState<HistoryPage | null>(null)
  const [offset, setOffset] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [searching, setSearching] = useState(false)

  const handleChange = (field: keyof typeof form, value: string) => {
    setForm(previous => ({ ...previous, [field]: value }))
  }

  const search = async (filters: typeof form, start: number) => {
    setSearching(true)
    setError(null)
    try {
      const response = await api.retrieveAll20(
        undefined,
        start,
        PAGE_SIZE,
        // Fineract adds no order of its own, so without one a run can move to another page between requests
        'atsih.id',
        'ASC',
        TRANSFER_TYPE_IDS[filters.transferType],
        filters.clientName || undefined,
        filters.clientId ? Number(filters.clientId) : undefined,
        filters.fromAccountId ? Number(filters.fromAccountId) : undefined,
        ACCOUNT_TYPE_IDS[filters.accountType],
        'en',
        'yyyy-MM-dd',
        filters.fromDate ? { fromDate: filters.fromDate } : undefined,
        filters.toDate ? { toDate: filters.toDate } : undefined
      )
      setResults(response.data as unknown as HistoryPage)
      setQuery(filters)
      setOffset(start)
    } catch (err) {
      const data = (err as AxiosError<ApiErrorResponse>).response?.data
      setResults(null)
      setError(
        data?.errors?.[0]?.defaultUserMessage ||
          data?.defaultUserMessage ||
          t('instructionsHistory.searchFailed')
      )
    } finally {
      setSearching(false)
    }
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    // Above 2^53 Number() rounds, which would search another id
    const tooLarge = (['clientId', 'fromAccountId'] as const).find(
      field => form[field] && !Number.isSafeInteger(Number(form[field]))
    )
    if (tooLarge) {
      setResults(null)
      setError(
        t('instructionsHistory.idTooLarge', {
          field: t(`instructionsHistory.${tooLarge}`),
        })
      )
      return
    }
    search(form, 0)
  }

  const rows = results?.pageItems ?? []
  const total = results?.totalFilteredRecords ?? rows.length
  const amountFormatter = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 20,
  })

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        showTitle
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('title'), href: '/organization' },
          { label: t('standingInstructionsHistory'), current: true },
        ]}
      />

      <div className="bg-white dark:bg-zinc-900 rounded-md border shadow p-5 max-w-2xl mx-auto">
        <form onSubmit={handleSubmit} className="space-y-6 p-6">
          <div className="space-y-2">
            <Label htmlFor="client-name">
              {t('instructionsHistory.clientName')}
            </Label>
            <Input
              id="client-name"
              value={form.clientName}
              onChange={event => handleChange('clientName', event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="client-id">
              {t('instructionsHistory.clientId')}
            </Label>
            <Input
              id="client-id"
              inputMode="numeric"
              value={form.clientId}
              onChange={event =>
                handleChange('clientId', event.target.value.replace(/\D/g, ''))
              }
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="transfer-type">
              {t('instructionsHistory.transferType')}
            </Label>
            <Select
              value={form.transferType}
              onValueChange={value => handleChange('transferType', value)}
            >
              <SelectTrigger id="transfer-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="account-transfer">
                  {t('instructionsHistory.accountTransfer')}
                </SelectItem>
                <SelectItem value="loan-repayment">
                  {t('instructionsHistory.loanRepayment')}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="account-type">
              {t('instructionsHistory.accountType')}
            </Label>
            <Select
              value={form.accountType}
              onValueChange={value => handleChange('accountType', value)}
            >
              <SelectTrigger id="account-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="savings-account">
                  {t('instructionsHistory.savingsAccount')}
                </SelectItem>
                <SelectItem value="loan-account">
                  {t('instructionsHistory.loanAccount')}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="from-account-id">
              {t('instructionsHistory.fromAccountId')}
            </Label>
            <Input
              id="from-account-id"
              inputMode="numeric"
              value={form.fromAccountId}
              onChange={event =>
                handleChange(
                  'fromAccountId',
                  event.target.value.replace(/\D/g, '')
                )
              }
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="from-date">
              {t('instructionsHistory.fromDate')}
            </Label>
            <Input
              id="from-date"
              type="date"
              max={maximumDate}
              value={form.fromDate}
              onChange={event => handleChange('fromDate', event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="to-date">{t('instructionsHistory.toDate')}</Label>
            <Input
              id="to-date"
              type="date"
              max={maximumDate}
              value={form.toDate}
              onChange={event => handleChange('toDate', event.target.value)}
            />
          </div>

          <div className="flex justify-center gap-4 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate('/organization')}
            >
              {t('common:actions.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={searching}
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
            >
              <Search className="mr-2 h-4 w-4" />
              {t('instructionsHistory.search')}
            </Button>
          </div>
        </form>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {results && (
        <div className="bg-white dark:bg-zinc-900 rounded-md border shadow mt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  {t('instructionsHistory.columns.fromClient')}
                </TableHead>
                <TableHead>
                  {t('instructionsHistory.columns.fromAccount')}
                </TableHead>
                <TableHead>
                  {t('instructionsHistory.columns.toClient')}
                </TableHead>
                <TableHead>
                  {t('instructionsHistory.columns.toAccount')}
                </TableHead>
                <TableHead>
                  {t('instructionsHistory.columns.executionTime')}
                </TableHead>
                <TableHead className="text-right">
                  {t('instructionsHistory.columns.amount')}
                </TableHead>
                <TableHead>{t('instructionsHistory.columns.status')}</TableHead>
                <TableHead>
                  {t('instructionsHistory.columns.errorLog')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-6">
                    {t('instructionsHistory.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row, index) => (
                  <TableRow key={offset + index}>
                    <TableCell>
                      {nameWithId(
                        row.fromClient?.displayName,
                        row.fromClient?.id
                      )}
                    </TableCell>
                    <TableCell>
                      {nameWithId(
                        row.fromAccount?.productName,
                        row.fromAccount?.id
                      )}
                    </TableCell>
                    <TableCell>
                      {nameWithId(row.toClient?.displayName, row.toClient?.id)}
                    </TableCell>
                    <TableCell>
                      {nameWithId(
                        row.toAccount?.productName,
                        row.toAccount?.id
                      )}
                    </TableCell>
                    <TableCell>
                      {formatDate(row.executionTime, i18n.language)}
                    </TableCell>
                    <TableCell className="text-right">
                      {row.amount == null
                        ? '—'
                        : amountFormatter.format(row.amount)}
                    </TableCell>
                    <TableCell>{row.status}</TableCell>
                    <TableCell className="whitespace-normal break-words">
                      {row.errorLog}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          {total > 0 && query && (
            <div className="flex items-center justify-between gap-4 border-t px-4 py-2 text-sm">
              <span>
                {t('common:pagination.showing', {
                  current: rows.length,
                  total,
                  page: Math.floor(offset / PAGE_SIZE) + 1,
                  pages: Math.ceil(total / PAGE_SIZE),
                })}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={searching || offset === 0}
                  onClick={() => search(query, offset - PAGE_SIZE)}
                >
                  {t('common:actions.previous')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={searching || offset + PAGE_SIZE >= total}
                  onClick={() => search(query, offset + PAGE_SIZE)}
                >
                  {t('common:actions.next')}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default InstructionsHistory
